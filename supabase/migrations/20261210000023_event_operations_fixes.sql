-- ============================================================================
-- 0023 EVENT OPERATIONS — fixes found by the event production lifecycle simulation
--
-- 1. Budget vs actual after a budget revision.
--   A project budget is created APPROVED from the proposal (v1). Revising it
--   (revise_event_budget → approve_event_budget) copies every line into v2 and
--   locks v1, so two budget lines now share the same proposal_item_id.
--   The cost roll-up looks a budget line up with
--     select id from event_budget_items where proposal_item_id = … limit 1
--   (app.cost_from_equipment_requirement, create_purchase_order_from_requirement,
--   and through the PO line app.cost_from_supplier_bill). Without an ORDER BY
--   that returns the oldest line, i.e. the LOCKED v1: equipment and supplier
--   costs booked after the revision landed on the locked budget and the approved
--   budget showed 0 actual for those lines ("budget vs actual" was wrong on the
--   screen people actually look at; project.actual_cost was right).
--
--   Fix: a cost allocation always points at the matching line of the project's
--   APPROVED budget (normalised by a trigger, whatever line the caller found),
--   and approving a revision moves the existing allocations to the new lines.
--
-- 2. send_event_proposal set the proposal back to SENT whatever its status: re-sending an
--    ACCEPTED proposal reopened it, and approve_event_proposal could then run a second
--    time (second APPROVED budget, 9 more milestones, 16 more tasks, duplicated
--    requirements). Closed proposals can no longer be sent.
--
-- 3. approve_event_proposal assigned the generated planning tasks from the project row it
--    had read before applying p_project_manager_id: when the project manager is first
--    named at approval, the tasks meant for the PM were created unassigned.
-- ============================================================================

-- The line of the project's APPROVED budget that corresponds to a budget line of
-- any version (same proposal item). Falls back to the line itself.
create or replace function app.current_budget_item(p_budget_item_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce((
    select cur.id
    from public.event_budget_items src
    join public.event_budgets sb on sb.id = src.budget_id
    join public.event_budgets cb on cb.project_id = sb.project_id and cb.status = 'APPROVED'
    join public.event_budget_items cur on cur.budget_id = cb.id and cur.proposal_item_id = src.proposal_item_id
    where src.id = p_budget_item_id and src.proposal_item_id is not null
    order by cb.version desc, cur.sort_order
    limit 1), p_budget_item_id)
$$;

create or replace function app.cost_allocation_budget_item() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.budget_item_id is not null then
    new.budget_item_id := app.current_budget_item(new.budget_item_id);
  end if;
  return new;
end $$;
drop trigger if exists trg_budget_item on public.project_cost_allocations;
create trigger trg_budget_item before insert or update on public.project_cost_allocations
  for each row execute function app.cost_allocation_budget_item();

-- Approve a DRAFT budget: previous approved versions are locked, the project
-- estimated cost follows the newly approved budget, and so do the actual costs.
create or replace function public.approve_event_budget(p_budget_id uuid) returns public.event_budgets
language plpgsql security definer set search_path = public as $$
declare b public.event_budgets;
begin
  perform app.assert_permission('events.budgets.write');
  select * into b from public.event_budgets where id = p_budget_id for update;
  if b.id is null then perform app.not_found('Budget', p_budget_id); end if;
  if b.status <> 'DRAFT' then raise exception using errcode = 'WE003', message = format('Only DRAFT budgets can be approved (is %s)', b.status); end if;
  update public.event_budgets set status = 'LOCKED', updated_by = auth.uid() where project_id = b.project_id and status = 'APPROVED';
  update public.event_budgets set status = 'APPROVED', approved_at = now(), approved_by = auth.uid(), updated_by = auth.uid() where id = b.id returning * into b;
  -- Move the cost allocations to the lines of the approved version (trg_budget_item picks the line),
  -- then recompute the actuals of every version from the allocations they still hold.
  update public.project_cost_allocations set budget_item_id = budget_item_id
  where event_project_id = b.project_id and budget_item_id is not null;
  update public.event_budget_items i
  set actual_cost = coalesce((select sum(a.amount) from public.project_cost_allocations a where a.budget_item_id = i.id), 0)
  from public.event_budgets eb
  where eb.id = i.budget_id and eb.project_id = b.project_id and eb.status in ('APPROVED','LOCKED');
  select * into b from public.event_budgets where id = b.id;
  update public.event_projects set estimated_cost = b.total_estimated_cost, updated_by = auth.uid() where id = b.project_id;
  insert into public.event_project_activity_logs (project_id, type, message, created_by)
  values (b.project_id, 'BUDGET_APPROVED', format('Budget v%s approved', b.version), auth.uid());
  return b;
end $$;

-- Repair existing data: allocations made after a revision that point at a locked line.
update public.project_cost_allocations set budget_item_id = budget_item_id
where budget_item_id is not null and budget_item_id is distinct from app.current_budget_item(budget_item_id);
update public.event_budget_items i
set actual_cost = coalesce((select sum(a.amount) from public.project_cost_allocations a where a.budget_item_id = i.id), 0)
from public.event_budgets eb
where eb.id = i.budget_id and eb.status in ('APPROVED','LOCKED')
  and i.actual_cost is distinct from coalesce((select sum(a.amount) from public.project_cost_allocations a where a.budget_item_id = i.id), 0);

-- Issue the current draft version (freezes it) and mark the proposal SENT.
create or replace function public.send_event_proposal(p_proposal_id uuid, p_to_email text default null) returns public.event_proposals
language plpgsql security definer set search_path = public as $$
declare pr public.event_proposals; v public.event_proposal_versions;
begin
  perform app.assert_permission('events.proposals.send');
  select * into pr from public.event_proposals where id = p_proposal_id for update;
  if pr.id is null then perform app.not_found('Proposal', p_proposal_id); end if;
  if pr.status in ('ACCEPTED','CANCELLED','SUPERSEDED','EXPIRED') then
    raise exception using errcode = 'WE003', message = format('Proposal is %s and cannot be sent again', pr.status);
  end if;
  select * into v from public.event_proposal_versions where id = pr.current_version_id;
  if not exists (select 1 from public.event_proposal_items where version_id = v.id and not is_optional) then
    raise exception using errcode = 'WE003', message = 'Proposal has no billable lines';
  end if;
  if v.status = 'DRAFT' then
    update public.event_proposal_versions set status = 'SUPERSEDED' where proposal_id = pr.id and status = 'ISSUED';
    update public.event_proposal_versions set status = 'ISSUED', issued_at = now(), updated_by = auth.uid() where id = v.id;
  end if;
  update public.event_proposals set status = 'SENT', sent_at = now(), sent_to_email = coalesce(p_to_email, sent_to_email, (select email::text from public.customers where id = pr.customer_id)), updated_by = auth.uid()
  where id = pr.id returning * into pr;
  update public.event_projects set status = 'NEGOTIATION' where id = pr.project_id and status = 'PROPOSAL_PREPARATION';
  insert into public.event_project_activity_logs (project_id, type, message, metadata, created_by)
  values (pr.project_id, 'PROPOSAL_SENT', format('Proposal %s v%s sent', pr.proposal_number, v.version_number), jsonb_build_object('proposalId', pr.id, 'versionId', v.id), auth.uid());
  return pr;
end 
$$;

-- Record customer approval. Creates budget, milestones, tasks, requirements, checklists, timeline.
create or replace function public.approve_event_proposal(p_proposal_id uuid, p_accepted_by_name text, p_method public.acceptance_method default 'SIGNED_DOCUMENT', p_notes text default null, p_project_manager_id uuid default null)
returns public.event_projects
language plpgsql security definer set search_path = public as $$
declare
  pr public.event_proposals; v public.event_proposal_versions; p public.event_projects; b public.event_budgets; it record;
  v_days numeric; v_cost numeric; ev_start timestamptz; ev_end timestamptz; setup_at timestamptz; dism_at timestamptz; ck uuid;
begin
  perform app.assert_permission('events.proposals.approve');
  select * into pr from public.event_proposals where id = p_proposal_id for update;
  if pr.id is null then perform app.not_found('Proposal', p_proposal_id); end if;
  if pr.status <> 'SENT' then raise exception using errcode = 'WE003', message = format('Only SENT proposals can be approved (is %s)', pr.status); end if;
  select * into v from public.event_proposal_versions where id = pr.current_version_id;
  if v.status <> 'ISSUED' then raise exception using errcode = 'WE003', message = 'Current version must be issued before approval'; end if;
  select * into p from public.event_projects where id = pr.project_id for update;

  update public.event_proposals set status = 'ACCEPTED', accepted_by_name = p_accepted_by_name, acceptance_method = p_method, acceptance_notes = p_notes, acceptance_recorded_by = auth.uid(), updated_by = auth.uid()
  where id = pr.id;
  update public.event_proposals set status = 'SUPERSEDED' where project_id = p.id and id <> pr.id and status in ('DRAFT','SENT');

  ev_start := coalesce(p.starts_at, now() + interval '30 days');
  ev_end := coalesce(p.ends_at, ev_start + interval '8 hours');
  setup_at := coalesce(p.setup_starts_at, ev_start - interval '1 day');
  dism_at := coalesce(p.dismantle_ends_at, ev_end + interval '12 hours');

  update public.event_projects
  set approved_proposal_id = pr.id, approved_version_id = v.id, contract_value = v.net_total, estimated_cost = v.total_cost,
      project_manager_id = coalesce(p_project_manager_id, project_manager_id), setup_starts_at = setup_at, dismantle_ends_at = dism_at,
      starts_at = ev_start, ends_at = ev_end, updated_by = auth.uid()
  where id = p.id;
  -- The tasks below are assigned from p: keep it in line with the project manager just set.
  p.project_manager_id := coalesce(p_project_manager_id, p.project_manager_id);
  -- Walk the status machine up to APPROVED from wherever the project is.
  if p.status = 'LEAD' then update public.event_projects set status = 'BRIEFING' where id = p.id; end if;
  if p.status in ('LEAD','BRIEFING') then update public.event_projects set status = 'CONCEPT_DEVELOPMENT' where id = p.id; end if;
  if p.status in ('LEAD','BRIEFING','CONCEPT_DEVELOPMENT') then update public.event_projects set status = 'PROPOSAL_PREPARATION' where id = p.id; end if;
  update public.event_projects set status = 'APPROVED' where id = p.id and status in ('PROPOSAL_PREPARATION','NEGOTIATION');
  update public.leads set status = 'WON' where id = p.lead_id and status not in ('WON','LOST');

  -- Budget from the approved version
  insert into public.event_budgets (project_id, version, status, source_version_id, currency, approved_at, approved_by, created_by)
  values (p.id, coalesce((select max(version) from public.event_budgets where project_id = p.id), 0) + 1, 'APPROVED', v.id, pr.currency, now(), auth.uid(), auth.uid())
  returning * into b;
  for it in select * from public.event_proposal_items where version_id = v.id and not is_optional order by sort_order loop
    v_days := it.duration;
    v_cost := it.total_cost;
    if it.category = 'EQUIPMENT' and it.equipment_id is not null and it.unit_cost = 0 then
      v_cost := app.internal_equipment_cost(it.equipment_id, v_days, it.quantity);
    end if;
    insert into public.event_budget_items (budget_id, category, description, proposal_item_id, equipment_id, supplier_id, quantity, unit, estimated_unit_cost, estimated_cost, revenue, sort_order)
    values (b.id, it.category, it.description, it.id, it.equipment_id, it.supplier_id, it.quantity * it.duration, it.unit, case when it.quantity * it.duration = 0 then 0 else round(v_cost / (it.quantity * it.duration), 3) end, v_cost, it.net, it.sort_order);

    if it.category = 'EQUIPMENT' and it.equipment_id is not null then
      insert into public.event_equipment_requirements (project_id, proposal_item_id, equipment_id, warehouse_id, quantity, starts_at, ends_at, internal_cost)
      values (p.id, it.id, it.equipment_id, p.warehouse_id, ceil(it.quantity)::int, setup_at, dism_at, v_cost);
    elsif it.category = 'STAFF' then
      insert into public.event_staff_requirements (project_id, proposal_item_id, role_title, headcount, starts_at, ends_at, budgeted_cost)
      values (p.id, it.id, coalesce(it.staff_role, it.description), ceil(it.quantity)::int, setup_at, dism_at, v_cost);
    elsif it.category in ('SUPPLIER','CATERING','ENTERTAINMENT','VENUE','DECORATION','LOGISTICS') then
      insert into public.event_supplier_requirements (project_id, proposal_item_id, supplier_id, category, description, quantity, estimated_cost)
      values (p.id, it.id, it.supplier_id, it.category, it.description, it.quantity, v_cost);
    end if;
  end loop;
  update public.event_projects set estimated_cost = (select total_estimated_cost from public.event_budgets where id = b.id) where id = p.id;

  -- Milestones + tasks
  insert into public.event_milestones (project_id, kind, title, due_at, sort_order) values
    (p.id, 'KICKOFF', 'Kick-off & planning', now() + interval '2 days', 1),
    (p.id, 'SUPPLIERS', 'Suppliers confirmed', ev_start - interval '21 days', 2),
    (p.id, 'EQUIPMENT', 'Equipment allocated', ev_start - interval '14 days', 3),
    (p.id, 'CREW', 'Crew scheduled', ev_start - interval '10 days', 4),
    (p.id, 'LOGISTICS', 'Logistics plan ready', ev_start - interval '7 days', 5),
    (p.id, 'SETUP', 'Setup & installation', setup_at, 6),
    (p.id, 'EVENT', 'Event live', ev_start, 7),
    (p.id, 'DISMANTLING', 'Dismantling & returns', ev_end, 8),
    (p.id, 'CLOSURE', 'Financial closure', ev_end + interval '14 days', 9);

  for it in select id, kind, due_at from public.event_milestones where project_id = p.id loop
    case it.kind
      when 'KICKOFF' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Internal kick-off meeting and production brief', 'PRODUCTION', 'HIGH', it.due_at, p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Confirm venue access, schedule and technical constraints', 'PRODUCTION', 'HIGH', it.due_at + interval '3 days', p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Issue deposit invoice to customer', 'FINANCE', 'HIGH', it.due_at, null, auth.uid());
      when 'SUPPLIERS' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Issue purchase orders to suppliers', 'PROCUREMENT', 'HIGH', it.due_at, p.project_manager_id, auth.uid());
      when 'EQUIPMENT' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Reserve equipment for setup → dismantling window', 'TECHNICAL', 'HIGH', it.due_at, p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Technical drawings and power plan', 'TECHNICAL', 'MEDIUM', it.due_at, null, auth.uid());
      when 'CREW' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Assign crew and freelancers to staff requirements', 'PRODUCTION', 'HIGH', it.due_at, p.project_manager_id, auth.uid());
      when 'LOGISTICS' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Plan deliveries, vehicles and drivers', 'LOGISTICS', 'HIGH', it.due_at, null, auth.uid()),
          (p.id, it.id, 'Prepare pick list and load plan', 'LOGISTICS', 'MEDIUM', it.due_at + interval '3 days', null, auth.uid());
      when 'SETUP' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, is_event_day, assignee_id, created_by) values
          (p.id, it.id, 'Load-in and installation per technical plan', 'EXECUTION', 'URGENT', it.due_at, true, p.project_manager_id, auth.uid()),
          (p.id, it.id, 'Technical checks (sound, lighting, LED, power)', 'EXECUTION', 'URGENT', it.due_at + interval '6 hours', true, null, auth.uid());
      when 'EVENT' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, is_event_day, assignee_id, created_by) values
          (p.id, it.id, 'Run of show and client handover', 'EXECUTION', 'URGENT', it.due_at, true, p.project_manager_id, auth.uid());
      when 'DISMANTLING' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, is_event_day, assignee_id, created_by) values
          (p.id, it.id, 'Dismantle, pack and load-out', 'EXECUTION', 'HIGH', it.due_at, true, null, auth.uid()),
          (p.id, it.id, 'Return equipment to warehouse and inspect', 'LOGISTICS', 'HIGH', it.due_at + interval '1 day', false, null, auth.uid());
      when 'CLOSURE' then
        insert into public.event_tasks (project_id, milestone_id, title, category, priority, due_at, assignee_id, created_by) values
          (p.id, it.id, 'Record staff hours, supplier bills and expenses', 'FINANCE', 'HIGH', it.due_at - interval '7 days', null, auth.uid()),
          (p.id, it.id, 'Issue final invoice and close project', 'FINANCE', 'HIGH', it.due_at, null, auth.uid());
      else null;
    end case;
  end loop;

  -- Checklists
  insert into public.event_checklists (project_id, kind, title, sort_order) values (p.id, 'INSTALLATION', 'Installation checklist', 1) returning id into ck;
  insert into public.event_checklist_items (checklist_id, label, sort_order) values
    (ck, 'Venue access confirmed and keys/badges collected', 1), (ck, 'Stage and structures assembled and levelled', 2), (ck, 'Power distribution installed and earthed', 3),
    (ck, 'Furniture and decoration placed per plan', 4), (ck, 'Safety walk-through done', 5);
  insert into public.event_checklists (project_id, kind, title, sort_order) values (p.id, 'TECHNICAL', 'Technical checklist', 2) returning id into ck;
  insert into public.event_checklist_items (checklist_id, label, sort_order) values
    (ck, 'Sound system line-checked and tuned', 1), (ck, 'Lighting rig focused and programmed', 2), (ck, 'LED screens mapped and content tested', 3),
    (ck, 'Microphones and playback tested', 4), (ck, 'Backup power and spares on site', 5);
  insert into public.event_checklists (project_id, kind, title, sort_order) values (p.id, 'DISMANTLING', 'Dismantling checklist', 3) returning id into ck;
  insert into public.event_checklist_items (checklist_id, label, sort_order) values
    (ck, 'Equipment counted and packed', 1), (ck, 'Damages photographed and reported', 2), (ck, 'Venue left clean and handed back', 3), (ck, 'Vehicles loaded and departed', 4);

  -- Timeline skeleton
  insert into public.event_timeline_entries (project_id, kind, title, starts_at, ends_at, sort_order) values
    (p.id, 'LOAD_IN', 'Load-in', setup_at, setup_at + interval '2 hours', 1),
    (p.id, 'SETUP', 'Installation', setup_at + interval '2 hours', ev_start - interval '2 hours', 2),
    (p.id, 'SOUNDCHECK', 'Technical checks', ev_start - interval '2 hours', ev_start - interval '30 minutes', 3),
    (p.id, 'SHOW', 'Event live', ev_start, ev_end, 4),
    (p.id, 'DISMANTLE', 'Dismantling', ev_end, dism_at, 5);

  insert into public.event_project_activity_logs (project_id, type, message, metadata, created_by)
  values (p.id, 'APPROVED', format('Proposal %s v%s approved by %s (%s)', pr.proposal_number, v.version_number, p_accepted_by_name, p_method), jsonb_build_object('proposalId', pr.id, 'versionId', v.id, 'contractValue', v.net_total), auth.uid());

  select * into p from public.event_projects where id = p.id;
  return p;
end 
$$;
