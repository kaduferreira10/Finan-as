-- Notificações de contas a vencer (04/12/2026) — já aplicado em produção
-- Preferências por pessoa (liga/desliga, hora, antecedência, fuso), aparelhos inscritos (Web Push),
-- configuração do servidor (chaves VAPID geradas pela própria função; token da rotina) e agendamento de hora em hora.

create table if not exists public.notif_prefs (
  user_id       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  ativo         boolean not null default true,
  hora          smallint not null default 9 check (hora between 0 and 23),
  antecedencia  smallint not null default 1 check (antecedencia in (0, 1, 3)),
  fuso          text not null default 'America/Sao_Paulo' check (char_length(fuso) between 1 and 60),
  ultimo_aviso  date,
  atualizado_em timestamptz not null default now()
);
create table if not exists public.push_inscricoes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint     text not null check (endpoint ~ '^https://' and char_length(endpoint) < 1000),
  p256dh       text not null check (char_length(p256dh) < 200),
  auth         text not null check (char_length(auth) < 100),
  aparelho     text check (aparelho is null or char_length(aparelho) <= 200),
  criado_em    timestamptz not null default now(),
  ultimo_envio timestamptz,
  unique (user_id, endpoint)
);
create index if not exists push_inscricoes_user_id_idx on public.push_inscricoes (user_id);
-- só o servidor (service role) lê: sem regras de acesso e sem permissão para anon/authenticated
create table if not exists public.push_config (
  id            smallint primary key default 1 check (id = 1),
  vapid_publica text,
  vapid_privada jsonb,
  token_rotina  text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  criado_em     timestamptz not null default now()
);
alter table public.notif_prefs     enable row level security;
alter table public.push_inscricoes enable row level security;
alter table public.push_config     enable row level security;
revoke all on public.push_config from anon, authenticated;

create policy "dono" on public.notif_prefs as permissive for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "assinante" on public.notif_prefs as restrictive for all to authenticated using ((select public.assinante_ativo())) with check ((select public.assinante_ativo()));
create policy "dono" on public.push_inscricoes as permissive for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "assinante" on public.push_inscricoes as restrictive for all to authenticated using ((select public.assinante_ativo())) with check ((select public.assinante_ativo()));

-- quem deve receber aviso agora: preferência ligada, é a hora escolhida no fuso da pessoa, ainda não avisado hoje,
-- assinatura ativa (ou teste em vigor) e pelo menos um aparelho inscrito. Só o servidor chama.
create or replace function public.usuarios_para_avisar()
returns table (user_id uuid, antecedencia smallint, hoje date)
language sql stable security definer set search_path = ''
as $$
  with p as (
    select n.user_id, n.antecedencia, n.hora, n.ultimo_aviso,
           coalesce((select z.name from pg_catalog.pg_timezone_names z where z.name = n.fuso), 'America/Sao_Paulo') as fuso
    from public.notif_prefs n
    where n.ativo
  )
  select p.user_id, p.antecedencia, (now() at time zone p.fuso)::date
  from p
  join public.assinantes a on a.user_id = p.user_id
  where extract(hour from now() at time zone p.fuso)::int = p.hora
    and (p.ultimo_aviso is null or p.ultimo_aviso < (now() at time zone p.fuso)::date)
    and (a.ativo or (a.teste_ate is not null and a.teste_ate > now()))
    and exists (select 1 from public.push_inscricoes i where i.user_id = p.user_id);
$$;
revoke execute on function public.usuarios_para_avisar() from public, anon, authenticated;

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
-- de hora em hora (minuto 2) chama a função "notificacoes", que avisa quem escolheu aquela hora
select cron.schedule('notificacoes-contas', '2 * * * *', $job$
  select net.http_post(
    url := 'https://gdgkbhcvonkieesivspy.supabase.co/functions/v1/notificacoes',
    body := '{"acao":"enviar"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-rotina', (select token_rotina from public.push_config where id = 1)),
    timeout_milliseconds := 30000)
$job$);
