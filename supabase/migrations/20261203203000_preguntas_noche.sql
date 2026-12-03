-- Preguntas de la noche: lo que la sala pregunta desde el celular y sus votos.
-- Solo crea tablas nuevas; no toca nada del muro.
-- RLS prendido y sin políticas para anónimos: todo entra y sale por la API del servidor,
-- que usa la llave secreta. El correo nunca viaja al navegador.

create table if not exists public.noche_preguntas (
  id uuid primary key default gen_random_uuid(),
  texto text not null check (char_length(texto) between 3 and 280),
  nombre text check (nombre is null or char_length(nombre) between 1 and 40),
  correo text check (correo is null or char_length(correo) between 3 and 254),
  votos int not null default 0 check (votos >= 0),
  estado text not null default 'abierta' check (estado in ('abierta', 'respondiendo', 'respondida')),
  oculta boolean not null default false,
  creado_en timestamptz not null default now()
);

create table if not exists public.noche_votos (
  pregunta_id uuid not null references public.noche_preguntas (id) on delete cascade,
  votante text not null check (char_length(votante) between 8 and 64),
  creado_en timestamptz not null default now(),
  primary key (pregunta_id, votante)
);

alter table public.noche_preguntas enable row level security;
alter table public.noche_votos enable row level security;

revoke all on public.noche_preguntas from anon, authenticated;
revoke all on public.noche_votos from anon, authenticated;
grant select, insert, update, delete on public.noche_preguntas to service_role;
grant select, insert, update, delete on public.noche_votos to service_role;

create index if not exists noche_preguntas_lista on public.noche_preguntas (oculta, estado, votos desc, creado_en);

-- Votar sin perder votos: la fila de la pregunta se bloquea mientras se cuenta,
-- así dos votos al mismo tiempo no se pisan. Repetir el voto no suma.
-- Devuelve el total de votos, o null si la pregunta no existe o está oculta.
create or replace function public.votar_pregunta(p_id uuid, p_votante text)
returns int
language plpgsql
set search_path = ''
as $$
declare
  total int;
begin
  perform 1 from public.noche_preguntas where id = p_id and not oculta for update;
  if not found then
    return null;
  end if;

  insert into public.noche_votos (pregunta_id, votante)
    values (p_id, p_votante)
    on conflict do nothing;

  update public.noche_preguntas
    set votos = (select count(*) from public.noche_votos where pregunta_id = p_id)
    where id = p_id
    returning votos into total;

  return total;
end;
$$;

-- Solo el servidor (la llave secreta) la puede usar.
revoke all on function public.votar_pregunta(uuid, text) from public, anon, authenticated;
grant execute on function public.votar_pregunta(uuid, text) to service_role;
