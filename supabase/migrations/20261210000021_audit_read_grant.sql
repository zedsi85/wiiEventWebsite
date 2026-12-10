-- ============================================================================
-- 0021 AUDIT READ GRANT
-- 0001 revoked every privilege on audit_logs from `authenticated`, and 0002 added the read policy
-- (audit_select, system.audit.read) without the table privilege a policy needs to take effect.
-- Every read of the audit log by a signed-in user therefore failed with
-- "permission denied for table audit_logs": System › Audit logs, and Overview › Activity through
-- public.activity_feed (security invoker).
--
-- Only SELECT is granted. Rows stay filtered by audit_select; inserts come from the audit trigger
-- (security definer); nobody can update or delete audit rows.
-- ============================================================================

grant select on public.audit_logs to authenticated;
