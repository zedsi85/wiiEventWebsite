-- ============================================================================
-- 0018 EVENT PRODUCTION — module additions (additive only)
-- Workflow functions the admin module needs that 0008 does not provide:
--   * assign_event_brief / decline_event_brief   (brief NEW → REVIEWING / DECLINED)
--   * reject_event_proposal                      (SENT → REJECTED, project back to preparation)
--   * revise_event_budget / approve_event_budget (editable DRAFT budget versions)
-- plus a trigger that recomputes budget-item estimates and freezes estimates on
-- non-draft budgets (actual_cost stays writable for the cost roll-up).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Briefs
-- ---------------------------------------------------------------------------
create or replace function public.assign_event_brief(p_brief_id uuid, p_user_id uuid default null) returns public.event_briefs
language plpgsql security definer set search_path = public as $$
declare b public.event_briefs;
begin
  perform app.assert_permission('events.briefs.write');
  select * into b from public.event_briefs where id = p_brief_id for update;
  if b.id is null then perform app.not_found('Event brief', p_brief_id); end if;
  if b.status in ('CONVERTED','DECLINED') then
    raise exception using errcode = 'WE003', message = format('Brief is already %s', b.status);
  end if;
  update public.event_briefs
  set assigned_to = p_user_id, status = case when status = 'NEW' and p_user_id is not null then 'REVIEWING'::public.event_brief_status else status end, updated_by = auth.uid()
  where id = b.id returning * into b;
  if b.lead_id is not null and p_user_id is not null then
    update public.leads set owner_id = coalesce(owner_id, p_user_id), status = case when status = 'NEW' then 'CONTACTED'::public.lead_status else status end where id = b.lead_id;
  end if;
  return b;
end $$;

create or replace function public.decline_event_brief(p_brief_id uuid, p_reason text) returns public.event_briefs
language plpgsql security definer set search_path = public as $$
declare b public.event_briefs;
begin
  perform app.assert_permission('events.briefs.write');
  select * into b from public.event_briefs where id = p_brief_id for update;
  if b.id is null then perform app.not_found('Event brief', p_brief_id); end if;
  if b.status in ('CONVERTED','DECLINED') then
    raise exception using errcode = 'WE003', message = format('Brief is already %s', b.status);
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception using errcode = '22023', message = 'A reason is required to decline a brief'; end if;
  update public.event_briefs set status = 'DECLINED', declined_reason = p_reason, updated_by = auth.uid() where id = b.id returning * into b;
  update public.leads set status = 'LOST', lost_reason = p_reason where id = b.lead_id and status not in ('WON','LOST');
  return b;
end $$;

-- ---------------------------------------------------------------------------
-- Proposals
-- ---------------------------------------------------------------------------
create or replace function public.reject_event_proposal(p_proposal_id uuid, p_reason text default null) returns public.event_proposals
language plpgsql security definer set search_path = public as $$
declare pr public.event_proposals;
begin
  perform app.assert_permission('events.proposals.write');
  select * into pr from public.event_proposals where id = p_proposal_id for update;
  if pr.id is null then perform app.not_found('Proposal', p_proposal_id); end if;
  if pr.status <> 'SENT' then
    raise exception using errcode = 'WE003', message = format('Only SENT proposals can be rejected (is %s)', pr.status);
  end if;
  update public.event_proposals set status = 'REJECTED', rejected_at = now(), rejection_reason = p_reason, updated_by = auth.uid()
  where id = pr.id returning * into pr;
  -- The project goes back to preparation so a revised proposal can be built.
  update public.event_projects set status = 'PROPOSAL_PREPARATION', updated_by = auth.uid() where id = pr.project_id and status = 'NEGOTIATION';
  insert into public.event_project_activity_logs (project_id, type, message, metadata, created_by)
  values (pr.project_id, 'PROPOSAL_REJECTED', format('Proposal %s rejected%s', pr.proposal_number, coalesce(': ' || nullif(p_reason, ''), '')), jsonb_build_object('proposalId', pr.id), auth.uid());
  return pr;
end $$;

-- ---------------------------------------------------------------------------
-- Budgets
-- ---------------------------------------------------------------------------
-- Estimates are recomputed from quantity × unit cost when either changes, and are
-- frozen once the budget is no longer a draft. actual_cost (roll-up) stays writable.
create or replace function app.budget_item_estimate() returns trigger
language plpgsql as $$
declare st public.budget_status;
begin
  if new.quantity is distinct from old.quantity or new.estimated_unit_cost is distinct from old.estimated_unit_cost
     or new.description is distinct from old.description or new.category is distinct from old.category
     or new.revenue is distinct from old.revenue or new.estimated_cost is distinct from old.estimated_cost then
    select status into st from public.event_budgets where id = new.budget_id;
    if st <> 'DRAFT' then
      raise exception using errcode = 'WE004', message = format('Budget is %s; create a revision to change estimates', st);
    end if;
    if new.quantity is distinct from old.quantity or new.estimated_unit_cost is distinct from old.estimated_unit_cost then
      new.estimated_cost := round(new.quantity * new.estimated_unit_cost, 3);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_estimate on public.event_budget_items;
create trigger trg_estimate before update on public.event_budget_items for each row execute function app.budget_item_estimate();

-- Copy the latest budget into a new editable DRAFT version (returns the existing draft if any).
create or replace function public.revise_event_budget(p_project_id uuid) returns public.event_budgets
language plpgsql security definer set search_path = public as $$
declare cur public.event_budgets; b public.event_budgets;
begin
  perform app.assert_permission('events.budgets.write');
  if not exists (select 1 from public.event_projects where id = p_project_id) then perform app.not_found('Event project', p_project_id); end if;
  select * into b from public.event_budgets where project_id = p_project_id and status = 'DRAFT' order by version desc limit 1;
  if b.id is not null then return b; end if;
  select * into cur from public.event_budgets where project_id = p_project_id order by version desc limit 1;
  insert into public.event_budgets (project_id, version, status, source_version_id, currency, notes, created_by)
  values (p_project_id, coalesce(cur.version, 0) + 1, 'DRAFT', cur.source_version_id, coalesce(cur.currency, 'TND'), cur.notes, auth.uid())
  returning * into b;
  if cur.id is not null then
    insert into public.event_budget_items (budget_id, category, description, proposal_item_id, equipment_id, supplier_id, quantity, unit, estimated_unit_cost, estimated_cost, actual_cost, revenue, notes, sort_order)
    select b.id, category, description, proposal_item_id, equipment_id, supplier_id, quantity, unit, estimated_unit_cost, estimated_cost, actual_cost, revenue, notes, sort_order
    from public.event_budget_items where budget_id = cur.id;
  end if;
  insert into public.event_project_activity_logs (project_id, type, message, created_by)
  values (p_project_id, 'BUDGET_REVISED', format('Budget v%s opened for revision', b.version), auth.uid());
  select * into b from public.event_budgets where id = b.id;
  return b;
end $$;

-- Approve a DRAFT budget: previous approved versions are locked and the project
-- estimated cost follows the newly approved budget.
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
  update public.event_projects set estimated_cost = b.total_estimated_cost, updated_by = auth.uid() where id = b.project_id;
  insert into public.event_project_activity_logs (project_id, type, message, created_by)
  values (b.project_id, 'BUDGET_APPROVED', format('Budget v%s approved', b.version), auth.uid());
  return b;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'public.assign_event_brief(uuid,uuid)', 'public.decline_event_brief(uuid,text)', 'public.reject_event_proposal(uuid,text)',
    'public.revise_event_budget(uuid)', 'public.approve_event_budget(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
