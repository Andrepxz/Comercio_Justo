do $$
begin
  if to_regclass('public.mensajes_chat') is not null then
    execute 'drop policy if exists "Lectura pública de mensajes" on public.mensajes_chat';
    execute 'drop policy if exists "Envío público de mensajes" on public.mensajes_chat';
    execute 'revoke all on public.mensajes_chat from anon, authenticated';
    execute 'alter table public.mensajes_chat enable row level security';
  end if;
end
$$;

create table if not exists public.perfiles_chat (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nombre text not null check (char_length(trim(nombre)) between 1 and 100),
  tipo text not null check (tipo in ('Productor', 'Comprador')),
  creado_en timestamptz not null default now()
);

alter table public.perfiles_chat
  add column if not exists email text;

update public.perfiles_chat p
set email = u.email
from auth.users u
where p.id = u.id
  and p.email is null;

create unique index if not exists perfiles_chat_email_idx
  on public.perfiles_chat (email);

alter table public.perfiles_chat enable row level security;
revoke all on public.perfiles_chat from anon, authenticated;
revoke select (id, nombre, tipo) on public.perfiles_chat from authenticated;
grant select (id, nombre, tipo) on public.perfiles_chat to authenticated;

drop policy if exists "Usuarios autenticados pueden ver perfiles" on public.perfiles_chat;
create policy "Usuarios autenticados pueden ver perfiles"
on public.perfiles_chat
for select
to authenticated
using (auth.uid() is not null);

create or replace function public.crear_perfil_chat()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tipo_perfil text;
  nombre_perfil text;
begin
  tipo_perfil := case
    when new.raw_user_meta_data ->> 'tipo' = 'Productor' then 'Productor'
    else 'Comprador'
  end;
  nombre_perfil := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''),
    new.email,
    'Usuario'
  );

  insert into public.perfiles_chat (id, email, nombre, tipo)
  values (new.id, new.email, nombre_perfil, tipo_perfil)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists crear_perfil_chat on auth.users;
create trigger crear_perfil_chat
after insert on auth.users
for each row execute function public.crear_perfil_chat();

insert into public.perfiles_chat (id, email, nombre, tipo)
select
  id,
  email,
  coalesce(
    nullif(trim(raw_user_meta_data ->> 'nombre'), ''),
    email,
    'Usuario'
  ),
  case
    when raw_user_meta_data ->> 'tipo' = 'Productor' then 'Productor'
    else 'Comprador'
  end
from auth.users
on conflict (id) do nothing;

create table if not exists public.productos_chat (
  producto_id text primary key,
  nombre_producto text not null,
  productor text not null,
  productor_id uuid not null references public.perfiles_chat(id),
  creado_en timestamptz not null default now()
);

alter table public.productos_chat enable row level security;
revoke all on public.productos_chat from anon, authenticated;
grant select, insert on public.productos_chat to authenticated;

drop policy if exists "Usuarios autenticados pueden ver productos de chat" on public.productos_chat;
create policy "Usuarios autenticados pueden ver productos de chat"
on public.productos_chat
for select
to authenticated
using (auth.uid() is not null);

drop policy if exists "Productores registran sus productos" on public.productos_chat;
create policy "Productores registran sus productos"
on public.productos_chat
for insert
to authenticated
with check (
  productor_id = auth.uid()
  and exists (
    select 1
    from public.perfiles_chat
    where id = auth.uid()
      and tipo = 'Productor'
  )
);

create table if not exists public.conversaciones_chat (
  id uuid primary key default gen_random_uuid(),
  producto_id text not null references public.productos_chat(producto_id),
  cliente_id uuid not null references public.perfiles_chat(id),
  productor_id uuid not null references public.perfiles_chat(id),
  creado_en timestamptz not null default now(),
  unique (producto_id, cliente_id),
  check (cliente_id <> productor_id)
);

create index if not exists conversaciones_chat_productor_idx
  on public.conversaciones_chat (productor_id, creado_en desc);

alter table public.conversaciones_chat enable row level security;
revoke all on public.conversaciones_chat from anon, authenticated;
grant select, insert on public.conversaciones_chat to authenticated;

drop policy if exists "Participantes ven sus conversaciones" on public.conversaciones_chat;
create policy "Participantes ven sus conversaciones"
on public.conversaciones_chat
for select
to authenticated
using (cliente_id = auth.uid() or productor_id = auth.uid());

drop policy if exists "Clientes abren conversaciones con el productor asignado" on public.conversaciones_chat;
create policy "Clientes abren conversaciones con el productor asignado"
on public.conversaciones_chat
for insert
to authenticated
with check (
  cliente_id = auth.uid()
  and exists (
    select 1
    from public.perfiles_chat
    where id = auth.uid()
      and tipo = 'Comprador'
  )
  and exists (
    select 1
    from public.productos_chat
    where producto_id = conversaciones_chat.producto_id
      and productor_id = conversaciones_chat.productor_id
  )
);

create table if not exists public.mensajes_privados (
  id uuid primary key default gen_random_uuid(),
  conversacion_id uuid not null references public.conversaciones_chat(id) on delete cascade,
  sender_id uuid not null references public.perfiles_chat(id),
  sender_nombre text not null,
  mensaje text not null check (char_length(trim(mensaje)) between 1 and 1000),
  creado_en timestamptz not null default now()
);

create index if not exists mensajes_privados_conversacion_idx
  on public.mensajes_privados (conversacion_id, creado_en);

alter table public.mensajes_privados enable row level security;
revoke all on public.mensajes_privados from anon, authenticated;
grant select, insert on public.mensajes_privados to authenticated;

drop policy if exists "Participantes leen mensajes" on public.mensajes_privados;
create policy "Participantes leen mensajes"
on public.mensajes_privados
for select
to authenticated
using (
  exists (
    select 1
    from public.conversaciones_chat
    where id = mensajes_privados.conversacion_id
      and (cliente_id = auth.uid() or productor_id = auth.uid())
  )
);

drop policy if exists "Participantes envian mensajes con su identidad" on public.mensajes_privados;
create policy "Participantes envian mensajes con su identidad"
on public.mensajes_privados
for insert
to authenticated
with check (
  sender_id = auth.uid()
  and sender_nombre = (
    select nombre
    from public.perfiles_chat
    where id = auth.uid()
  )
  and exists (
    select 1
    from public.conversaciones_chat
    where id = mensajes_privados.conversacion_id
      and (cliente_id = auth.uid() or productor_id = auth.uid())
  )
);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversaciones_chat'
  ) then
    alter publication supabase_realtime add table public.conversaciones_chat;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'mensajes_privados'
  ) then
    alter publication supabase_realtime add table public.mensajes_privados;
  end if;
end
$$;

notify pgrst, 'reload schema';
