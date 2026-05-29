-- ============================================================
--  PRODE MUNDIAL 2026 — Script de base de datos (Supabase)
--  Pegá TODO este contenido en: Supabase -> SQL Editor -> New query -> Run
--  Es seguro correrlo más de una vez.
-- ============================================================

-- ---------- PERFILES ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  is_admin boolean not null default false,
  created_at timestamptz default now()
);
alter table public.profiles enable row level security;
drop policy if exists profiles_select_all on public.profiles;
create policy profiles_select_all on public.profiles for select using (true);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Crea el perfil automáticamente al registrarse
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(new.email,'@',1)));
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- CONFIGURACIÓN (puntajes y cierre) ----------
create table if not exists public.config (
  id int primary key default 1,
  exact_points int not null default 5,
  outcome_points int not null default 3,
  lock_minutes int not null default 60,
  constraint single_row check (id = 1)
);
insert into public.config (id) values (1) on conflict (id) do nothing;
alter table public.config enable row level security;
drop policy if exists config_select_all on public.config;
create policy config_select_all on public.config for select using (true);
drop policy if exists config_admin_update on public.config;
create policy config_admin_update on public.config for update
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- ---------- PARTIDOS ----------
create table if not exists public.matches (
  id text primary key,
  ordering int,
  phase text,
  home text,
  away text,
  kickoff timestamptz,
  venue text,
  locked boolean not null default false,
  result_home int,
  result_away int
);
alter table public.matches enable row level security;
drop policy if exists matches_select_all on public.matches;
create policy matches_select_all on public.matches for select using (true);
drop policy if exists matches_admin_write on public.matches;
create policy matches_admin_write on public.matches for all
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_admin));

-- ---------- PRONÓSTICOS ----------
create table if not exists public.predictions (
  user_id uuid references auth.users(id) on delete cascade,
  match_id text references public.matches(id) on delete cascade,
  pred_home int not null check (pred_home >= 0),
  pred_away int not null check (pred_away >= 0),
  updated_at timestamptz default now(),
  primary key (user_id, match_id)
);
alter table public.predictions enable row level security;

-- Cada uno ve solo SUS pronósticos (nadie ve los del resto)
drop policy if exists pred_select_own on public.predictions;
create policy pred_select_own on public.predictions for select using (auth.uid() = user_id);

-- Solo se puede cargar/editar hasta "lock_minutes" antes del partido, sin resultado y no cerrado
drop policy if exists pred_insert_own on public.predictions;
create policy pred_insert_own on public.predictions for insert with check (
  auth.uid() = user_id and exists (
    select 1 from public.matches m, public.config c
    where m.id = match_id and c.id = 1
      and m.locked = false and m.result_home is null
      and m.kickoff is not null
      and now() < m.kickoff - make_interval(mins => c.lock_minutes)
  )
);
drop policy if exists pred_update_own on public.predictions;
create policy pred_update_own on public.predictions for update
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id and exists (
      select 1 from public.matches m, public.config c
      where m.id = match_id and c.id = 1
        and m.locked = false and m.result_home is null
        and m.kickoff is not null
        and now() < m.kickoff - make_interval(mins => c.lock_minutes)
    )
  );

-- ---------- TABLA DE POSICIONES (devuelve solo puntajes, nunca los pronósticos ajenos) ----------
create or replace function public.get_leaderboard()
returns table (user_id uuid, name text, points bigint, exact_count bigint, hits bigint)
language sql security definer set search_path = public as $$
  select pr.id, pr.name,
    coalesce(sum(case
      when p.pred_home = m.result_home and p.pred_away = m.result_away then c.exact_points
      when sign(p.pred_home - p.pred_away) = sign(m.result_home - m.result_away) then c.outcome_points
      else 0 end), 0)::bigint as points,
    coalesce(sum(case when p.pred_home = m.result_home and p.pred_away = m.result_away then 1 else 0 end), 0)::bigint as exact_count,
    coalesce(sum(case when (p.pred_home = m.result_home and p.pred_away = m.result_away)
      or sign(p.pred_home - p.pred_away) = sign(m.result_home - m.result_away) then 1 else 0 end), 0)::bigint as hits
  from public.profiles pr
  left join public.predictions p on p.user_id = pr.id
  left join public.matches m on m.id = p.match_id and m.result_home is not null and m.result_away is not null
  cross join public.config c
  where c.id = 1
  group by pr.id, pr.name
  order by points desc, exact_count desc, pr.name;
$$;
grant execute on function public.get_leaderboard() to anon, authenticated;

-- ---------- CARGA DE LOS 104 PARTIDOS ----------
insert into public.matches (id, ordering, phase, home, away, kickoff, venue) values
  ('m1', 1, 'Grupo A', 'MÉXICO', 'SUDÁFRICA', '2026-06-11T21:00:00+00:00', 'Ciudad de México'),
  ('m2', 2, 'Grupo A', 'COREA del SUR', 'REP. CHECA', '2026-06-12T04:00:00+00:00', 'Guadalajara'),
  ('m3', 3, 'Grupo B', 'CANADÁ', 'BOSNIA y HERZEG.', '2026-06-12T19:00:00+00:00', 'Toronto'),
  ('m4', 4, 'Grupo D', 'ESTADOS UNIDOS', 'PARAGUAY', '2026-06-13T04:00:00+00:00', 'Los Angeles'),
  ('m5', 5, 'Grupo C', 'HAITÍ', 'ESCOCIA', '2026-06-14T01:00:00+00:00', 'Boston'),
  ('m6', 6, 'Grupo D', 'AUSTRALIA', 'TURQUÍA', '2026-06-14T07:00:00+00:00', 'Vancouver'),
  ('m7', 7, 'Grupo C', 'BRASIL', 'MARRUECOS', '2026-06-13T22:00:00+00:00', 'N. York/N. Jersey'),
  ('m8', 8, 'Grupo B', 'CATAR', 'SUIZA', '2026-06-13T22:00:00+00:00', 'San Francisco'),
  ('m9', 9, 'Grupo E', 'COSTA de MARFIL', 'ECUADOR', '2026-06-14T23:00:00+00:00', 'Filadelfia'),
  ('m10', 10, 'Grupo E', 'ALEMANIA', 'CURAZAO', '2026-06-14T18:00:00+00:00', 'Houston'),
  ('m11', 11, 'Grupo F', 'PAÍSES BAJOS', 'JAPÓN', '2026-06-14T21:00:00+00:00', 'Dallas'),
  ('m12', 12, 'Grupo F', 'SUECIA', 'TÚNEZ', '2026-06-15T04:00:00+00:00', 'Monterrey'),
  ('m13', 13, 'Grupo H', 'ARABIA SAUDITA', 'URUGUAY', '2026-06-15T22:00:00+00:00', 'Miami'),
  ('m14', 14, 'Grupo H', 'ESPAÑA', 'CABO VERDE', '2026-06-15T16:00:00+00:00', 'Atlanta'),
  ('m15', 15, 'Grupo G', 'IRÁN', 'NUEVA ZELANDA', '2026-06-16T04:00:00+00:00', 'Los Angeles'),
  ('m16', 16, 'Grupo G', 'BÉLGICA', 'EGIPTO', '2026-06-15T22:00:00+00:00', 'Seattle'),
  ('m17', 17, 'Grupo I', 'FRANCIA', 'SENEGAL', '2026-06-16T19:00:00+00:00', 'N. York/N. Jersey'),
  ('m18', 18, 'Grupo I', 'IRAK', 'NORUEGA', '2026-06-16T22:00:00+00:00', 'Boston'),
  ('m19', 19, 'Grupo J', 'ARGENTINA', 'ARGELIA', '2026-06-17T02:00:00+00:00', 'Kansas City'),
  ('m20', 20, 'Grupo J', 'AUSTRIA', 'JORDANIA', '2026-06-17T07:00:00+00:00', 'San Francisco'),
  ('m21', 21, 'Grupo L', 'GHANA', 'PANAMÁ', '2026-06-17T23:00:00+00:00', 'Toronto'),
  ('m22', 22, 'Grupo L', 'INGLATERRA', 'CROACIA', '2026-06-17T21:00:00+00:00', 'Dallas'),
  ('m23', 23, 'Grupo K', 'PORTUGAL', 'REP. del CONGO', '2026-06-17T18:00:00+00:00', 'Houston'),
  ('m24', 24, 'Grupo K', 'UZBEKISTÁN', 'COLOMBIA', '2026-06-18T04:00:00+00:00', 'Ciudad de México'),
  ('m25', 25, 'Grupo A', 'REP. CHECA', 'SUDÁFRICA', '2026-06-18T16:00:00+00:00', 'Atlanta'),
  ('m26', 26, 'Grupo B', 'SUIZA', 'BOSNIA y HERZEG.', '2026-06-18T22:00:00+00:00', 'Los Angeles'),
  ('m27', 27, 'Grupo B', 'CANADÁ', 'CATAR', '2026-06-19T01:00:00+00:00', 'Vancouver'),
  ('m28', 28, 'Grupo A', 'MÉXICO', 'COREA del SUR', '2026-06-19T03:00:00+00:00', 'Guadalajara'),
  ('m29', 29, 'Grupo C', 'BRASIL', 'HAITÍ', '2026-06-20T00:30:00+00:00', 'Filadelfia'),
  ('m30', 30, 'Grupo C', 'ESCOCIA', 'MARRUECOS', '2026-06-19T22:00:00+00:00', 'Boston'),
  ('m31', 31, 'Grupo D', 'TURQUÍA', 'PARAGUAY', '2026-06-20T06:00:00+00:00', 'San Francisco'),
  ('m32', 32, 'Grupo D', 'ESTADOS UNIDOS', 'AUSTRALIA', '2026-06-19T22:00:00+00:00', 'Seattle'),
  ('m33', 33, 'Grupo E', 'ALEMANIA', 'COSTA de MARFIL', '2026-06-20T20:00:00+00:00', 'Toronto'),
  ('m34', 34, 'Grupo E', 'ECUADOR', 'CURAZAO', '2026-06-21T01:00:00+00:00', 'Kansas City'),
  ('m35', 35, 'Grupo F', 'PAÍSES BAJOS', 'SUECIA', '2026-06-20T18:00:00+00:00', 'Houston'),
  ('m36', 36, 'Grupo F', 'TÚNEZ', 'JAPÓN', '2026-06-21T06:00:00+00:00', 'Monterrey'),
  ('m37', 37, 'Grupo H', 'URUGUAY', 'CABO VERDE', '2026-06-21T22:00:00+00:00', 'Miami'),
  ('m38', 38, 'Grupo H', 'ESPAÑA', 'ARABIA SAUDITA', '2026-06-21T16:00:00+00:00', 'Atlanta'),
  ('m39', 39, 'Grupo G', 'BÉLGICA', 'IRÁN', '2026-06-21T22:00:00+00:00', 'Los Angeles'),
  ('m40', 40, 'Grupo G', 'NUEVA ZELANDA', 'EGIPTO', '2026-06-22T04:00:00+00:00', 'Vancouver'),
  ('m41', 41, 'Grupo I', 'NORUEGA', 'SENEGAL', '2026-06-23T00:00:00+00:00', 'N. York/N. Jersey'),
  ('m42', 42, 'Grupo I', 'FRANCIA', 'IRAK', '2026-06-22T21:00:00+00:00', 'Filadelfia'),
  ('m43', 43, 'Grupo J', 'ARGENTINA', 'AUSTRIA', '2026-06-22T18:00:00+00:00', 'Dallas'),
  ('m44', 44, 'Grupo J', 'JORDANIA', 'ARGELIA', '2026-06-23T06:00:00+00:00', 'San Francisco'),
  ('m45', 45, 'Grupo L', 'INGLATERRA', 'GHANA', '2026-06-23T20:00:00+00:00', 'Boston'),
  ('m46', 46, 'Grupo L', 'PANAMÁ', 'CROACIA', '2026-06-23T23:00:00+00:00', 'Toronto'),
  ('m47', 47, 'Grupo K', 'PORTUGAL', 'UZBEKISTÁN', '2026-06-23T18:00:00+00:00', 'Houston'),
  ('m48', 48, 'Grupo K', 'COLOMBIA', 'REP. del CONGO', '2026-06-24T04:00:00+00:00', 'Guadalajara'),
  ('m49', 49, 'Grupo C', 'ESCOCIA', 'BRASIL', '2026-06-24T22:00:00+00:00', 'Miami'),
  ('m50', 50, 'Grupo C', 'MARRUECOS', 'HAITÍ', '2026-06-24T22:00:00+00:00', 'Atlanta'),
  ('m51', 51, 'Grupo B', 'SUIZA', 'CANADÁ', '2026-06-24T22:00:00+00:00', 'Vancouver'),
  ('m52', 52, 'Grupo B', 'BOSNIA y HERZEG.', 'CATAR', '2026-06-24T22:00:00+00:00', 'Seattle'),
  ('m53', 53, 'Grupo A', 'REP. CHECA', 'MÉXICO', '2026-06-25T03:00:00+00:00', 'Ciudad de México'),
  ('m54', 54, 'Grupo A', 'SUDÁFRICA', 'COREA del SUR', '2026-06-25T03:00:00+00:00', 'Monterrey'),
  ('m55', 55, 'Grupo E', 'CURAZAO', 'COSTA de MARFIL', '2026-06-25T20:00:00+00:00', 'Filadelfia'),
  ('m56', 56, 'Grupo E', 'ECUADOR', 'ALEMANIA', '2026-06-25T20:00:00+00:00', 'N. York/N. Jersey'),
  ('m57', 57, 'Grupo F', 'JAPÓN', 'SUECIA', '2026-06-26T00:00:00+00:00', 'Dallas'),
  ('m58', 58, 'Grupo F', 'TÚNEZ', 'PAÍSES BAJOS', '2026-06-26T00:00:00+00:00', 'Kansas City'),
  ('m59', 59, 'Grupo D', 'TURQUÍA', 'ESTADOS UNIDOS', '2026-06-26T05:00:00+00:00', 'Los Angeles'),
  ('m60', 60, 'Grupo D', 'PARAGUAY', 'AUSTRALIA', '2026-06-26T05:00:00+00:00', 'San Francisco'),
  ('m61', 61, 'Grupo I', 'NORUEGA', 'FRANCIA', '2026-06-26T19:00:00+00:00', 'Boston'),
  ('m62', 62, 'Grupo I', 'SENEGAL', 'IRAK', '2026-06-26T19:00:00+00:00', 'Toronto'),
  ('m63', 63, 'Grupo G', 'EGIPTO', 'IRÁN', '2026-06-27T06:00:00+00:00', 'Seattle'),
  ('m64', 64, 'Grupo G', 'NUEVA ZELANDA', 'BÉLGICA', '2026-06-27T06:00:00+00:00', 'Vancouver'),
  ('m65', 65, 'Grupo H', 'CABO VERDE', 'ARABIA SAUDITA', '2026-06-27T01:00:00+00:00', 'Houston'),
  ('m66', 66, 'Grupo H', 'URUGUAY', 'ESPAÑA', '2026-06-27T02:00:00+00:00', 'Guadalajara'),
  ('m67', 67, 'Grupo L', 'PANAMÁ', 'INGLATERRA', '2026-06-27T21:00:00+00:00', 'N. York/N. Jersey'),
  ('m68', 68, 'Grupo L', 'CROACIA', 'GHANA', '2026-06-27T21:00:00+00:00', 'Filadelfia'),
  ('m69', 69, 'Grupo J', 'ARGELIA', 'AUSTRIA', '2026-06-28T03:00:00+00:00', 'Kansas City'),
  ('m70', 70, 'Grupo J', 'JORDANIA', 'ARGENTINA', '2026-06-28T03:00:00+00:00', 'Dallas'),
  ('m71', 71, 'Grupo K', 'COLOMBIA', 'PORTUGAL', '2026-06-27T23:30:00+00:00', 'Miami'),
  ('m72', 72, 'Grupo K', 'REP. del CONGO', 'UZBEKISTÁN', '2026-06-27T23:30:00+00:00', 'Atlanta'),
  ('m73', 73, 'Dieciseisavos', NULL, NULL, '2026-06-28T22:00:00+00:00', 'Los Angeles'),
  ('m74', 74, 'Dieciseisavos', NULL, NULL, '2026-06-29T20:30:00+00:00', 'Boston'),
  ('m75', 75, 'Dieciseisavos', NULL, NULL, '2026-06-30T03:00:00+00:00', 'Monterrey'),
  ('m76', 76, 'Dieciseisavos', NULL, NULL, '2026-06-29T18:00:00+00:00', 'Houston'),
  ('m77', 77, 'Dieciseisavos', NULL, NULL, '2026-06-30T21:00:00+00:00', 'N. York/N. Jersey'),
  ('m78', 78, 'Dieciseisavos', NULL, NULL, '2026-06-30T18:00:00+00:00', 'Dallas'),
  ('m79', 79, 'Dieciseisavos', NULL, NULL, '2026-07-01T03:00:00+00:00', 'Ciudad de México'),
  ('m80', 80, 'Dieciseisavos', NULL, NULL, '2026-07-01T16:00:00+00:00', 'Atlanta'),
  ('m81', 81, 'Dieciseisavos', NULL, NULL, '2026-07-02T03:00:00+00:00', 'San Francisco'),
  ('m82', 82, 'Dieciseisavos', NULL, NULL, '2026-07-01T23:00:00+00:00', 'Seattle'),
  ('m83', 83, 'Dieciseisavos', NULL, NULL, '2026-07-02T23:00:00+00:00', 'Toronto'),
  ('m84', 84, 'Dieciseisavos', NULL, NULL, '2026-07-02T22:00:00+00:00', 'Los Angeles'),
  ('m85', 85, 'Dieciseisavos', NULL, NULL, '2026-07-04T06:00:00+00:00', 'Vancouver'),
  ('m86', 86, 'Dieciseisavos', NULL, NULL, '2026-07-03T22:00:00+00:00', 'Miami'),
  ('m87', 87, 'Dieciseisavos', NULL, NULL, '2026-07-04T02:30:00+00:00', 'Kansas City'),
  ('m88', 88, 'Dieciseisavos', NULL, NULL, '2026-07-03T19:00:00+00:00', 'Dallas'),
  ('m89', 89, 'Octavos de final', NULL, NULL, '2026-07-04T21:00:00+00:00', 'Filadelfia'),
  ('m90', 90, 'Octavos de final', NULL, NULL, '2026-07-04T18:00:00+00:00', 'Houston'),
  ('m91', 91, 'Octavos de final', NULL, NULL, '2026-07-05T20:00:00+00:00', 'N. York/N. Jersey'),
  ('m92', 92, 'Octavos de final', NULL, NULL, '2026-07-06T02:00:00+00:00', 'Ciudad de México'),
  ('m93', 93, 'Octavos de final', NULL, NULL, '2026-07-06T20:00:00+00:00', 'Dallas'),
  ('m94', 94, 'Octavos de final', NULL, NULL, '2026-07-07T03:00:00+00:00', 'Seattle'),
  ('m95', 95, 'Octavos de final', NULL, NULL, '2026-07-07T16:00:00+00:00', 'Atlanta'),
  ('m96', 96, 'Octavos de final', NULL, NULL, '2026-07-07T23:00:00+00:00', 'Vancouver'),
  ('m97', 97, 'Cuartos de final', NULL, NULL, '2026-07-09T20:00:00+00:00', 'Boston'),
  ('m98', 98, 'Cuartos de final', NULL, NULL, '2026-07-10T22:00:00+00:00', 'Los Angeles'),
  ('m99', 99, 'Cuartos de final', NULL, NULL, '2026-07-11T21:00:00+00:00', 'Miami'),
  ('m100', 100, 'Cuartos de final', NULL, NULL, '2026-07-12T02:00:00+00:00', 'Kansas City'),
  ('m101', 101, 'Semifinales', NULL, NULL, '2026-07-14T20:00:00+00:00', 'Dallas'),
  ('m102', 102, 'Semifinales', NULL, NULL, '2026-07-15T19:00:00+00:00', 'Atlanta'),
  ('m103', 103, 'Tercer puesto', NULL, NULL, '2026-07-18T21:00:00+00:00', 'Miami'),
  ('m104', 104, 'Final', NULL, NULL, '2026-07-19T19:00:00+00:00', 'N. York/N. Jersey')
on conflict (id) do nothing;
