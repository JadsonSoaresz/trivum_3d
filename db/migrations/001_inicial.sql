-- Dinheiro sempre em centavos. Custos usam numeric (centavos com fração):
-- o arredondamento só acontece no valor final (RNF-12).

create function hoje() returns date language sql stable as
$$ select (now() at time zone 'America/Sao_Paulo')::date $$;

create function empresa_atual() returns uuid language sql stable as
$$ select nullif(current_setting('app.empresa_id', true), '')::uuid $$;

create function usuario_atual() returns uuid language sql stable as
$$ select nullif(current_setting('app.usuario_id', true), '')::uuid $$;

create table empresa (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  documento text, telefone text, email text, endereco text,
  logo_arquivo_id uuid,
  texto_condicoes text not null default '50% de sinal na aprovação e saldo na entrega.',
  texto_rodape text not null default 'Obrigado pela preferência!',
  validade_dias int not null default 7 check (validade_dias > 0),
  prazo_dias int not null default 7 check (prazo_dias >= 0),
  tarifa_kwh_centavos numeric not null default 100 check (tarifa_kwh_centavos >= 0),
  hora_trabalho_centavos int not null default 2500 check (hora_trabalho_centavos >= 0),
  margem_padrao numeric not null default 40,
  margem_minima numeric not null default 20,
  impostos_pct numeric not null default 10 check (impostos_pct >= 0 and impostos_pct < 100),
  reserva_falhas_pct numeric not null default 10 check (reserva_falhas_pct >= 0),
  perda_filamento_pct numeric not null default 5 check (perda_filamento_pct >= 0),
  configurada boolean not null default false,
  criado_em timestamptz not null default now()
);

create table usuario (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  nome text not null,
  email text not null,
  senha_hash text not null,
  perfil text not null check (perfil in ('dono','vendas','producao','financeiro')),
  ativo boolean not null default true,
  totp_segredo text,
  totp_ativo boolean not null default false,
  totp_ultimo_passo bigint not null default 0,
  criado_em timestamptz not null default now(),
  unique (empresa_id, id)
);
create unique index usuario_email on usuario (lower(email));

-- Tabelas de acesso: só o servidor lê, fora do papel da empresa.
create table sessao (
  token_hash text primary key,
  usuario_id uuid not null references usuario(id) on delete cascade,
  expira_em timestamptz not null
);
create table recuperacao_senha (
  token_hash text primary key,
  usuario_id uuid not null references usuario(id) on delete cascade,
  expira_em timestamptz not null
);

create table contador (
  empresa_id uuid not null default empresa_atual() references empresa(id),
  tipo text not null,
  valor int not null,
  primary key (empresa_id, tipo)
);

create table cliente (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  tipo text not null default 'PF' check (tipo in ('PF','PJ')),
  nome text not null,
  documento text, telefone text, email text,
  observacoes text, preferencias text,
  arquivado_em timestamptz, anonimizado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (empresa_id, id)
);

create table cliente_endereco (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  cliente_id uuid not null,
  apelido text, cep text, logradouro text, numero text, complemento text,
  bairro text, cidade text, uf text,
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, cliente_id) references cliente(empresa_id, id) on delete cascade
);
create index on cliente_endereco (cliente_id);

-- RNF-08: registro de quem abriu ou exportou dados pessoais.
create table acesso_cliente (
  id bigint generated always as identity primary key,
  empresa_id uuid not null default empresa_atual() references empresa(id),
  cliente_id uuid not null,
  usuario_id uuid default usuario_atual(),
  acao text not null,
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, cliente_id) references cliente(empresa_id, id) on delete cascade
);
create index on acesso_cliente (cliente_id, criado_em desc);

create table material (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  tipo text not null,
  marca text not null default '',
  cor text not null,
  cor_hex text not null default '#888888',
  estoque_minimo_g numeric not null default 0 check (estoque_minimo_g >= 0),
  arquivado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (empresa_id, id)
);

create table carretel (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  material_id uuid not null,
  numero int not null,
  lote text,
  peso_inicial_g numeric not null check (peso_inicial_g > 0),
  peso_atual_g numeric not null check (peso_atual_g >= 0),
  tara_g numeric not null default 200 check (tara_g >= 0),
  preco_centavos int not null check (preco_centavos >= 0),
  comprado_em date not null default hoje(),
  arquivado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (empresa_id, id),
  foreign key (empresa_id, material_id) references material(empresa_id, id)
);
create index on carretel (material_id);

create table impressora (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  nome text not null,
  marca text not null default '', modelo text not null default '',
  volume_x int, volume_y int, volume_z int,
  potencia_w numeric not null default 150 check (potencia_w >= 0),
  valor_centavos int not null default 0 check (valor_centavos >= 0),
  data_compra date,
  vida_util_horas int not null default 4000 check (vida_util_horas > 0),
  manutencao_hora_centavos numeric not null default 75 check (manutencao_hora_centavos >= 0),
  status text not null default 'livre'
    check (status in ('livre','imprimindo','pausada','erro','manutencao','desativada')),
  minutos_iniciais int not null default 0 check (minutos_iniciais >= 0),
  minutos_totais int not null default 0 check (minutos_totais >= 0),
  carretel_id uuid,
  arquivado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (empresa_id, id),
  foreign key (empresa_id, carretel_id) references carretel(empresa_id, id)
);

create table bico (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  impressora_id uuid not null,
  diametro numeric not null check (diametro > 0),
  material text not null default 'Latão',
  instalado_em date not null default hoje(),
  removido_em date,
  minutos int not null default 0,
  foreign key (empresa_id, impressora_id) references impressora(empresa_id, id)
);
create unique index bico_instalado on bico (impressora_id) where removido_em is null;

create table perfil_impressao (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  impressora_id uuid not null,
  material_tipo text not null,
  nome text not null,
  camada_mm numeric, temp_bico int, temp_mesa int, velocidade int, preenchimento int,
  observacoes text,
  foreign key (empresa_id, impressora_id) references impressora(empresa_id, id)
);

create table manutencao_plano (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  impressora_id uuid not null,
  item text not null,
  intervalo_horas int check (intervalo_horas > 0),
  intervalo_dias int check (intervalo_dias > 0),
  minutos_base int not null default 0,
  data_base date not null default hoje(),
  ativo boolean not null default true,
  unique (empresa_id, id),
  check (intervalo_horas is not null or intervalo_dias is not null),
  foreign key (empresa_id, impressora_id) references impressora(empresa_id, id)
);

create table manutencao (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  impressora_id uuid not null,
  plano_id uuid,
  data date not null default hoje(),
  tipo text not null check (tipo in ('preventiva','corretiva')),
  descricao text not null,
  pecas text,
  custo_centavos int not null default 0 check (custo_centavos >= 0),
  responsavel text,
  minutos_na_data int not null,
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, impressora_id) references impressora(empresa_id, id),
  foreign key (empresa_id, plano_id) references manutencao_plano(empresa_id, id)
);
create index on manutencao (impressora_id);

create table arquivo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  finalidade text not null check (finalidade in ('pedido','foto','logo')),
  pedido_id uuid,
  nome text not null,
  tipo text not null,
  tamanho bigint not null,
  versao int not null default 1,
  criado_por uuid default usuario_atual(),
  criado_em timestamptz not null default now(),
  unique (empresa_id, id)
);

create table orcamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  numero int not null,
  cliente_id uuid not null,
  status text not null default 'rascunho'
    check (status in ('rascunho','enviado','aprovado','recusado','vencido')),
  validade date not null,
  prazo_dias int not null default 7 check (prazo_dias >= 0),
  margem_pct numeric not null,
  impostos_pct numeric not null,
  preco_manual_centavos int check (preco_manual_centavos >= 0),
  desconto_pct numeric not null default 0 check (desconto_pct >= 0 and desconto_pct < 100),
  modelagem_centavos int not null default 0 check (modelagem_centavos >= 0),
  pintura_centavos int not null default 0 check (pintura_centavos >= 0),
  acabamento_centavos int not null default 0 check (acabamento_centavos >= 0),
  embalagem_centavos int not null default 0 check (embalagem_centavos >= 0),
  frete_centavos int not null default 0 check (frete_centavos >= 0),
  custo_centavos numeric not null default 0,
  custo_fixo_centavos numeric not null default 0,
  preco_base_centavos int not null default 0,
  preco_final_centavos int not null default 0,
  margem_real_pct numeric not null default 0,
  liberado_por uuid,
  condicoes text not null default '',
  observacoes text,
  motivo_recusa text,
  enviado_em timestamptz, decidido_em timestamptz,
  criado_por uuid default usuario_atual(),
  criado_em timestamptz not null default now(),
  unique (empresa_id, id),
  unique (empresa_id, numero),
  foreign key (empresa_id, cliente_id) references cliente(empresa_id, id)
);
create index on orcamento (empresa_id, status);
create index on orcamento (cliente_id);

create table orcamento_item (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  orcamento_id uuid not null,
  ordem int not null,
  descricao text not null,
  quantidade int not null check (quantidade > 0),
  material_id uuid not null,
  impressora_id uuid not null,
  modo text not null check (modo in ('peca','mesa')),
  pecas_por_mesa int not null default 1 check (pecas_por_mesa > 0),
  tempo_min numeric not null check (tempo_min > 0),
  peso_g numeric not null check (peso_g > 0),
  mao_obra_min numeric not null default 0 check (mao_obra_min >= 0),
  foto_arquivo_id uuid,
  -- RN-01: custos do dia
  preco_kg_centavos numeric not null,
  potencia_w numeric not null,
  tarifa_kwh_centavos numeric not null,
  maquina_hora_centavos numeric not null,
  hora_trabalho_centavos numeric not null,
  perda_pct numeric not null,
  reserva_pct numeric not null,
  custo_centavos numeric not null,
  preco_centavos int not null,
  foreign key (empresa_id, orcamento_id) references orcamento(empresa_id, id) on delete cascade,
  foreign key (empresa_id, material_id) references material(empresa_id, id),
  foreign key (empresa_id, impressora_id) references impressora(empresa_id, id),
  foreign key (empresa_id, foto_arquivo_id) references arquivo(empresa_id, id)
);
create index on orcamento_item (orcamento_id);

create table pedido (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  numero int not null,
  cliente_id uuid not null,
  orcamento_id uuid unique,
  status text not null default 'aprovado'
    check (status in ('aprovado','producao','acabamento','conferencia','pronto','entregue','cancelado')),
  prazo date not null,
  prioridade int not null default 1 check (prioridade between 0 and 3),
  responsavel_id uuid,
  total_centavos int not null check (total_centavos >= 0),
  impostos_pct numeric not null default 0,
  custo_orcado_centavos numeric not null default 0,
  custo_fixo_centavos numeric not null default 0,
  observacoes text,
  entrega_tipo text check (entrega_tipo in ('retirada','motoboy','transportadora')),
  entrega_rastreio text,
  aprovado_em timestamptz not null default now(),
  entregue_em timestamptz, cancelado_em timestamptz,
  motivo_cancelamento text,
  unique (empresa_id, id),
  unique (empresa_id, numero),
  foreign key (empresa_id, cliente_id) references cliente(empresa_id, id),
  foreign key (empresa_id, orcamento_id) references orcamento(empresa_id, id),
  foreign key (empresa_id, responsavel_id) references usuario(empresa_id, id)
);
create index on pedido (empresa_id, status);
create index on pedido (empresa_id, aprovado_em);
create index on pedido (cliente_id);
alter table arquivo add foreign key (empresa_id, pedido_id) references pedido(empresa_id, id);
create index on arquivo (pedido_id);

create table pedido_item (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  pedido_id uuid not null,
  ordem int not null,
  descricao text not null,
  quantidade int not null check (quantidade > 0),
  material_id uuid, impressora_id uuid,
  precisa_imprimir boolean not null default true,
  pecas_por_mesa int not null default 1 check (pecas_por_mesa > 0),
  tempo_peca_min numeric not null default 0,
  peso_peca_g numeric not null default 0,
  preco_centavos int not null default 0,
  conferidas int not null default 0 check (conferidas >= 0 and conferidas <= quantidade),
  reprovadas int not null default 0 check (reprovadas >= 0),
  unique (empresa_id, id),
  foreign key (empresa_id, pedido_id) references pedido(empresa_id, id),
  foreign key (empresa_id, material_id) references material(empresa_id, id),
  foreign key (empresa_id, impressora_id) references impressora(empresa_id, id)
);
create index on pedido_item (pedido_id);

create table trabalho (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  pedido_item_id uuid not null,
  impressora_id uuid, carretel_id uuid,
  pecas int not null check (pecas > 0),
  pecas_boas int not null default 0 check (pecas_boas >= 0 and pecas_boas <= pecas),
  tempo_previsto_min numeric not null,
  peso_previsto_g numeric not null,
  status text not null default 'fila'
    check (status in ('fila','imprimindo','pausado','concluido','falha','cancelado')),
  ordem int not null default 0,
  iniciado_em timestamptz, pausado_em timestamptz,
  segundos_pausados int not null default 0,
  concluido_em timestamptz,
  tempo_real_min numeric, peso_real_g numeric,
  custo_real_centavos numeric,
  motivo_falha text check (motivo_falha in ('descolou','entupiu','faltou_filamento','faltou_energia','deformou','outro')),
  observacao text,
  origem_id uuid,
  criado_em timestamptz not null default now(),
  unique (empresa_id, id),
  foreign key (empresa_id, pedido_item_id) references pedido_item(empresa_id, id),
  foreign key (empresa_id, impressora_id) references impressora(empresa_id, id),
  foreign key (empresa_id, carretel_id) references carretel(empresa_id, id)
);
-- RN-06: uma impressora tem só um trabalho em andamento por vez.
create unique index trabalho_em_andamento on trabalho (impressora_id)
  where status in ('imprimindo','pausado');
create index on trabalho (pedido_item_id);
create index on trabalho (empresa_id, status);
create index on trabalho (empresa_id, concluido_em);

create table movimento_estoque (
  id bigint generated always as identity primary key,
  empresa_id uuid not null default empresa_atual() references empresa(id),
  carretel_id uuid not null,
  tipo text not null check (tipo in ('entrada','consumo','perda','ajuste')),
  gramas numeric not null,
  trabalho_id uuid,
  usuario_id uuid default usuario_atual(),
  observacao text,
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, carretel_id) references carretel(empresa_id, id),
  foreign key (empresa_id, trabalho_id) references trabalho(empresa_id, id)
);
create index on movimento_estoque (carretel_id);

create table pagamento (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  pedido_id uuid not null,
  descricao text not null,
  valor_centavos int not null check (valor_centavos > 0),
  vencimento date not null,
  recebido_em date,
  forma text check (forma in ('pix','cartao','dinheiro','boleto')),
  taxa_centavos int not null default 0 check (taxa_centavos >= 0),
  cancelado boolean not null default false,
  criado_em timestamptz not null default now(),
  foreign key (empresa_id, pedido_id) references pedido(empresa_id, id)
);
create index on pagamento (pedido_id);
create index on pagamento (empresa_id, vencimento);

create table despesa (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default empresa_atual() references empresa(id),
  descricao text not null,
  categoria text not null,
  tipo text not null check (tipo in ('fixa','variavel')),
  valor_centavos int not null check (valor_centavos > 0),
  vencimento date not null,
  pago_em date,
  -- Filamento, energia etc. já entram no custo de cada pedido; descontar de novo
  -- no lucro contaria o mesmo gasto duas vezes. No caixa, sempre conta.
  ja_no_custo boolean not null default false,
  criado_em timestamptz not null default now()
);
create index on despesa (empresa_id, vencimento);

create table auditoria (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references empresa(id),
  tabela text not null,
  registro_id uuid not null,
  campo text not null,
  valor_anterior text, valor_novo text,
  usuario_id uuid,
  criado_em timestamptz not null default now()
);
create index on auditoria (registro_id, id desc);
create index on auditoria (empresa_id, id desc);

-- RNF-13: grava usuário, data e valor anterior dos campos passados no gatilho.
create function auditar() returns trigger language plpgsql as $$
declare
  campo text;
  antes jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  depois jsonb := to_jsonb(new);
  emp uuid := case when tg_table_name = 'empresa' then (depois->>'id')::uuid else (depois->>'empresa_id')::uuid end;
begin
  foreach campo in array tg_argv loop
    if (antes->>campo) is distinct from (depois->>campo) then
      insert into auditoria (empresa_id, tabela, registro_id, campo, valor_anterior, valor_novo, usuario_id)
      values (emp, tg_table_name, (depois->>'id')::uuid, campo, antes->>campo, depois->>campo, usuario_atual());
    end if;
  end loop;
  return new;
end $$;

create trigger auditoria_empresa after update on empresa for each row execute function
  auditar('tarifa_kwh_centavos','hora_trabalho_centavos','margem_padrao','margem_minima','impostos_pct','reserva_falhas_pct','perda_filamento_pct');
create trigger auditoria_usuario after insert or update on usuario for each row execute function auditar('perfil','ativo');
create trigger auditoria_orcamento after insert or update on orcamento for each row execute function
  auditar('status','preco_final_centavos','desconto_pct','margem_pct','liberado_por');
create trigger auditoria_pedido after insert or update on pedido for each row execute function
  auditar('status','prazo','prioridade','responsavel_id','total_centavos','entrega_tipo','entrega_rastreio');
create trigger auditoria_carretel after insert or update on carretel for each row execute function auditar('peso_atual_g','preco_centavos');
create trigger auditoria_impressora after update on impressora for each row execute function auditar('status','valor_centavos');
create trigger auditoria_trabalho after update on trabalho for each row execute function auditar('status');
create trigger auditoria_pagamento after insert or update on pagamento for each row execute function auditar('valor_centavos','recebido_em','cancelado');
create trigger auditoria_despesa after insert or update on despesa for each row execute function auditar('valor_centavos','pago_em');

-- ---------------------------------------------------------------------------
-- Visões. security_invoker faz a regra de acesso por empresa valer também aqui.

create view item_progresso with (security_invoker = true) as
select i.*,
  least(i.quantidade, case when i.precisa_imprimir
    then greatest(0, coalesce(t.boas, 0) - i.reprovadas) else i.quantidade end)::int as prontas,
  coalesce(t.na_fila, 0)::int as na_fila
from pedido_item i
left join (
  select pedido_item_id,
    sum(pecas_boas) as boas,
    sum(pecas) filter (where status in ('fila','imprimindo','pausado')) as na_fila
  from trabalho group by pedido_item_id
) t on t.pedido_item_id = i.id;

-- EST-03: a reserva é calculada pelo que falta imprimir, então nunca fica dessincronizada.
-- RN-12: ao cancelar, o pedido sai da conta e o material volta a ficar disponível.
create view material_saldo with (security_invoker = true) as
select m.*,
  coalesce(c.saldo, 0) as saldo_g,
  coalesce(r.reservado, 0) as reservado_g,
  coalesce(c.saldo, 0) - coalesce(r.reservado, 0) as disponivel_g,
  c.preco_kg as preco_kg_centavos,
  coalesce(c.carreteis, 0)::int as carreteis
from material m
left join (
  select material_id,
    sum(peso_atual_g) filter (where arquivado_em is null) as saldo,
    count(*) filter (where arquivado_em is null) as carreteis,
    -- Média ponderada do que há em estoque; sem estoque, o último preço pago.
    coalesce(
      sum(preco_centavos * 1000.0 / peso_inicial_g * peso_atual_g) filter (where arquivado_em is null)
        / nullif(sum(peso_atual_g) filter (where arquivado_em is null), 0),
      (array_agg(preco_centavos * 1000.0 / peso_inicial_g order by comprado_em desc, criado_em desc))[1]
    ) as preco_kg
  from carretel group by material_id
) c on c.material_id = m.id
left join (
  select i.material_id, sum((i.quantidade - i.prontas) * i.peso_peca_g) as reservado
  from item_progresso i join pedido p on p.id = i.pedido_id
  where p.status not in ('entregue','cancelado') and i.precisa_imprimir
  group by i.material_id
) r on r.material_id = m.id;

-- IMP-10: depreciação + manutenção. Depois de 200 h registradas aqui,
-- o gasto real de manutenção substitui a estimativa.
create view impressora_custo with (security_invoker = true) as
select i.id as impressora_id,
  i.valor_centavos::numeric / i.vida_util_horas as depreciacao_hora,
  case when h.horas >= 200 and coalesce(m.custo, 0) > 0 then m.custo / h.horas
       else i.manutencao_hora_centavos end as manutencao_hora,
  (h.horas >= 200 and coalesce(m.custo, 0) > 0) as manutencao_real
from impressora i
cross join lateral (select (i.minutos_totais - i.minutos_iniciais) / 60.0 as horas) h
left join (select impressora_id, sum(custo_centavos)::numeric as custo from manutencao group by 1) m
  on m.impressora_id = i.id;

create view plano_situacao with (security_invoker = true) as
select p.*, i.nome as impressora_nome,
  (i.minutos_totais - p.minutos_base) / 60.0 as horas_desde,
  hoje() - p.data_base as dias_desde,
  (coalesce((i.minutos_totais - p.minutos_base) / 60.0 >= p.intervalo_horas, false)
    or coalesce(hoje() - p.data_base >= p.intervalo_dias, false)) as vencido
from manutencao_plano p join impressora i on i.id = p.impressora_id
where p.ativo and i.arquivado_em is null and i.status <> 'desativada';

-- QUA-02: custo real = trabalhos (inclusive falhas) + mão de obra e extras orçados.
-- Enquanto o pedido não termina, vale o maior entre o orçado e o já gasto.
create view pedido_resultado with (security_invoker = true) as
select p.id, p.empresa_id, p.status, p.aprovado_em, p.cliente_id, p.numero,
  case when p.status = 'cancelado' then 0 else p.total_centavos end as faturado,
  case when p.status = 'cancelado' then 0 else p.total_centavos * p.impostos_pct / 100 end as impostos,
  coalesce(t.gasto, 0) as gasto_impressao,
  coalesce(t.perdido, 0) as gasto_falhas,
  case
    when p.status = 'cancelado' then coalesce(t.gasto, 0)
    when p.status in ('pronto','entregue') then coalesce(t.gasto, 0) + p.custo_fixo_centavos
    else greatest(p.custo_orcado_centavos, coalesce(t.gasto, 0) + p.custo_fixo_centavos)
  end as custo
from pedido p
left join (
  select i.pedido_id, sum(t.custo_real_centavos) as gasto,
    sum(t.custo_real_centavos) filter (where t.status = 'falha') as perdido
  from trabalho t join pedido_item i on i.id = t.pedido_item_id group by 1
) t on t.pedido_id = p.id;

-- ---------------------------------------------------------------------------
-- RNF-04: isolamento por empresa dentro do banco.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'trivum_app') then
    create role trivum_app nologin;
  end if;
  execute format('grant trivum_app to %I', current_user);
end $$;

do $$
declare t text;
begin
  execute format('grant usage on schema %I to trivum_app', current_schema());
  foreach t in array array['usuario','contador','cliente','cliente_endereco','acesso_cliente','material',
    'carretel','impressora','bico','perfil_impressao','manutencao_plano','manutencao','arquivo','orcamento',
    'orcamento_item','pedido','pedido_item','trabalho','movimento_estoque','pagamento','despesa','auditoria']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy por_empresa on %I to trivum_app using (empresa_id = empresa_atual()) with check (empresa_id = empresa_atual())', t);
    execute format('grant select, insert, update, delete on %I to trivum_app', t);
  end loop;
end $$;

alter table empresa enable row level security;
create policy propria on empresa to trivum_app using (id = empresa_atual()) with check (id = empresa_atual());
grant select, update on empresa to trivum_app;
-- Sem política: no Supabase, a API pública não alcança estas tabelas.
alter table sessao enable row level security;
alter table recuperacao_senha enable row level security;

grant select on item_progresso, material_saldo, impressora_custo, plano_situacao, pedido_resultado to trivum_app;
-- O histórico só aceita inclusão.
revoke update, delete on auditoria, acesso_cliente from trivum_app;
