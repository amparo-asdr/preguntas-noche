-- «Súmate al código»: cada participante deja su usuario de GitHub para que lo inviten al repo.
-- RLS prendido y sin políticas, como noche_preguntas y noche_votos: todo pasa por /api/equipo
-- con la llave secreta. La lista nunca sale hacia el navegador, solo cuántos son.

create table if not exists public.noche_equipo (
  usuario text primary key
    check (usuario ~ '^[a-z0-9](?:[a-z0-9-]{0,38})$'), -- usuario de GitHub, siempre en minúscula
  nombre text check (nombre is null or char_length(nombre) between 1 and 40),
  invitado_en timestamptz,
  error text,
  creado_en timestamptz not null default now()
);

alter table public.noche_equipo enable row level security;

revoke all on public.noche_equipo from anon, authenticated;
grant select, insert, update, delete on public.noche_equipo to service_role;
