-- Orçamentos, lançamentos fixos e cartões de crédito (03/12/2026)
-- Já aplicado em produção (em 5 partes: orcamentos_e_recorrentes, cartoes_e_faturas,
-- lancamentos_fixos_cartao_colunas, rls_liga_tabelas_novas, rls_regras_*).
-- Mesmo padrão de segurança das outras tabelas: cada pessoa só vê o que é dela ("dono")
-- e só com assinatura ativa ou teste em vigor ("assinante", restritiva).

-- Orçamento: limite mensal por categoria de saída
create table if not exists public.orcamentos (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  categoria text not null check (char_length(categoria) between 1 and 60),
  limite    numeric(14,2) not null check (limite > 0),
  criado_em timestamptz not null default now(),
  unique (user_id, categoria)
);

-- Lançamentos fixos: entram sozinhos todo mês no dia escolhido
create table if not exists public.recorrentes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo        text not null check (tipo in ('entrada','saida')),
  valor       numeric(14,2) not null check (valor > 0),
  descricao   text check (descricao is null or char_length(descricao) <= 80),
  categoria   text not null,
  necessidade text check (necessidade is null or necessidade in ('muito','pouco','nao')),
  dia         smallint not null check (dia between 1 and 31),
  inicio      text not null check (inicio ~ '^\d{4}-\d{2}$'),   -- primeiro mês (AAAA-MM)
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);
create index if not exists recorrentes_user_id_idx on public.recorrentes (user_id);

-- Cartões de crédito
create table if not exists public.cartoes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome       text not null check (char_length(nome) between 1 and 40),
  fechamento smallint not null check (fechamento between 1 and 31),
  vencimento smallint not null check (vencimento between 1 and 31),
  limite     numeric(14,2) check (limite is null or limite > 0),
  criado_em  timestamptz not null default now()
);
create index if not exists cartoes_user_id_idx on public.cartoes (user_id);

-- Faturas marcadas como pagas (mes = mês do vencimento, AAAA-MM)
create table if not exists public.faturas_pagas (
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cartao_id uuid not null references public.cartoes(id) on delete cascade,
  mes       text not null check (mes ~ '^\d{4}-\d{2}$'),
  pago_em   timestamptz not null default now(),
  primary key (cartao_id, mes)
);
create index if not exists faturas_pagas_user_id_idx on public.faturas_pagas (user_id);

-- Lançamentos: vínculo com o fixo que o gerou, com o cartão e parcelas
alter table public.lancamentos add column if not exists recorrente_id  uuid references public.recorrentes(id) on delete set null;
alter table public.lancamentos add column if not exists recorrente_mes text;
alter table public.lancamentos add column if not exists cartao_id      uuid references public.cartoes(id) on delete set null;
alter table public.lancamentos add column if not exists parcela        smallint;
alter table public.lancamentos add column if not exists parcelas       smallint;
alter table public.lancamentos add column if not exists grupo          uuid;
-- um fixo gera no máximo um lançamento por mês, mesmo com o app aberto em dois aparelhos
create unique index if not exists lancamentos_recorrente_mes_uq on public.lancamentos (recorrente_id, recorrente_mes) where recorrente_id is not null;
create index if not exists lancamentos_cartao_id_idx on public.lancamentos (cartao_id);

-- Segurança (RLS)
alter table public.orcamentos    enable row level security;
alter table public.recorrentes   enable row level security;
alter table public.cartoes       enable row level security;
alter table public.faturas_pagas enable row level security;
create policy "dono" on public.orcamentos as permissive for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "assinante" on public.orcamentos as restrictive for all to authenticated using ((select public.assinante_ativo())) with check ((select public.assinante_ativo()));
create policy "dono" on public.recorrentes as permissive for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "assinante" on public.recorrentes as restrictive for all to authenticated using ((select public.assinante_ativo())) with check ((select public.assinante_ativo()));
create policy "dono" on public.cartoes as permissive for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "assinante" on public.cartoes as restrictive for all to authenticated using ((select public.assinante_ativo())) with check ((select public.assinante_ativo()));
create policy "dono" on public.faturas_pagas as permissive for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "assinante" on public.faturas_pagas as restrictive for all to authenticated using ((select public.assinante_ativo())) with check ((select public.assinante_ativo()));

-- meses em que a pessoa apagou o lançamento fixo (AAAA-MM): o app não recria nesses meses
alter table public.recorrentes add column if not exists pulados text[] not null default '{}';
