-- Foto do comprovante (03/12/2026) — já aplicado em produção
-- Bucket privado: cada pessoa só lê/grava/apaga na pasta com o próprio id (comprovantes/<user_id>/...)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprovantes', 'comprovantes', false, 5242880, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do nothing;
alter table public.lancamentos add column if not exists comprovante text;   -- caminho do arquivo no bucket

create policy "comprovantes: ver os proprios" on storage.objects for select to authenticated
  using (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.assinante_ativo()));
create policy "comprovantes: enviar na propria pasta" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.assinante_ativo()));
create policy "comprovantes: apagar os proprios" on storage.objects for delete to authenticated
  using (bucket_id = 'comprovantes' and (storage.foldername(name))[1] = (select auth.uid())::text and (select public.assinante_ativo()));
