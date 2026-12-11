-- ============================================================================
-- 0025 An event project cannot be COMPLETED while one of its issued invoices is still unpaid.
-- Owner's rule (2026-12-11). Same body as 20261103000008_events.sql with the check added (marked NEW).
-- No table, column or signature change.
-- ============================================================================
create or replace function public.transition_event_project(p_project_id uuid, p_status public.event_project_status, p_reason text default null) returns public.event_projects
language plpgsql security definer set search_path = public as $$
declare p public.event_projects; v_open int; v_due numeric; v_numbers text;
begin
  perform app.assert_permission('events.projects.write');
  select * into p from public.event_projects where id = p_project_id for update;
  if p.id is null then perform app.not_found('Event project', p_project_id); end if;
  if p_status in ('CANCELLED','LOST') then
    perform public.release_reservations('EVENT_PROJECT', p.id, coalesce(p_reason, p_status::text));
    update public.event_tasks set status = 'CANCELLED' where project_id = p.id and status in ('TODO','IN_PROGRESS','BLOCKED');
    update public.event_equipment_requirements set status = 'CANCELLED' where project_id = p.id and status in ('REQUIRED','RESERVED');
    update public.leads set status = 'LOST', lost_reason = p_reason where id = p.lead_id and status not in ('WON','LOST');
    update public.event_projects set status = p_status, cancellation_reason = case when p_status = 'CANCELLED' then p_reason end, lost_reason = case when p_status = 'LOST' then p_reason end, updated_by = auth.uid()
    where id = p.id returning * into p;
  elsif p_status = 'COMPLETED' then
    perform app.assert_permission('events.projects.close');
    -- NEW: every issued invoice of the project must be fully paid (or credited) before closing.
    select count(*), coalesce(sum(i.balance_due), 0), string_agg(coalesce(i.invoice_number, i.id::text), ', ' order by i.invoice_number)
      into v_open, v_due, v_numbers
      from public.invoices i
     where i.event_project_id = p.id and i.status in ('ISSUED','PARTIALLY_PAID') and i.balance_due > 0;
    if v_open > 0 then
      raise exception using errcode = 'WE003',
        message = format('The project cannot be closed: %s invoice(s) still unpaid (%s), %s %s due', v_open, v_numbers, to_char(v_due, 'FM999G999G990D000'), p.currency),
        hint = 'Record the payments, or issue a credit note, then close the project.';
    end if;
    update public.inventory_reservations set status = 'RELEASED', released_at = now(), release_reason = 'Project completed' where source_type = 'EVENT_PROJECT' and source_id = p.id and status in ('HELD','CONFIRMED');
    update public.event_projects set status = 'COMPLETED', updated_by = auth.uid() where id = p.id returning * into p;
  else
    update public.event_projects set status = p_status, updated_by = auth.uid() where id = p.id returning * into p;
  end if;
  return p;
end $$;
