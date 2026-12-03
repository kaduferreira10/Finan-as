-- Planos concluídos (03/12/2026)
-- concluido_em: quando a pessoa marcou "Plano concluído" (vazio = plano em andamento)
-- lancamento_id: a saída lançada ao concluir (se o lançamento for apagado, o vínculo some e o plano continua concluído)
alter table public.planos add column if not exists concluido_em timestamptz;
alter table public.planos add column if not exists lancamento_id uuid references public.lancamentos(id) on delete set null;
create index if not exists planos_lancamento_id_idx on public.planos (lancamento_id);
