-- ============================================================================
-- 0014 STORAGE
-- Private buckets + object policies. Files are served through signed URLs
-- generated server-side; nothing is public.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('documents', 'documents', false, 26214400, array['application/pdf','image/png','image/jpeg','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/plain']),
  ('equipment-images', 'equipment-images', false, 10485760, array['image/png','image/jpeg','image/webp']),
  ('customer-files', 'customer-files', false, 26214400, null)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "documents read" on storage.objects;
create policy "documents read" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and app.has_permission('system.documents.read'));
drop policy if exists "documents write" on storage.objects;
create policy "documents write" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and app.has_permission('system.documents.write'));
drop policy if exists "documents update" on storage.objects;
create policy "documents update" on storage.objects for update to authenticated
  using (bucket_id = 'documents' and app.has_permission('system.documents.write'));
drop policy if exists "documents delete" on storage.objects;
create policy "documents delete" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and app.has_permission('system.settings.write'));

drop policy if exists "equipment images read" on storage.objects;
create policy "equipment images read" on storage.objects for select to authenticated
  using (bucket_id = 'equipment-images' and app.has_permission('catalog.equipment.read'));
drop policy if exists "equipment images write" on storage.objects;
create policy "equipment images write" on storage.objects for insert to authenticated
  with check (bucket_id = 'equipment-images' and app.has_permission('catalog.equipment.write'));
drop policy if exists "equipment images update" on storage.objects;
create policy "equipment images update" on storage.objects for update to authenticated
  using (bucket_id = 'equipment-images' and app.has_permission('catalog.equipment.write'));
drop policy if exists "equipment images delete" on storage.objects;
create policy "equipment images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'equipment-images' and app.has_permission('catalog.equipment.write'));

drop policy if exists "customer files read" on storage.objects;
create policy "customer files read" on storage.objects for select to authenticated
  using (bucket_id = 'customer-files' and app.has_permission('crm.customers.read'));
drop policy if exists "customer files write" on storage.objects;
create policy "customer files write" on storage.objects for insert to authenticated
  with check (bucket_id = 'customer-files' and app.has_permission('crm.customers.write'));
drop policy if exists "customer files delete" on storage.objects;
create policy "customer files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'customer-files' and app.has_permission('crm.customers.write'));
