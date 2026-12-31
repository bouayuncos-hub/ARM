-- =====================================================================
-- A.R.M — Base de données Supabase (projet arm-boua)
-- À exécuter une seule fois dans un projet Supabase vide (SQL Editor > Run).
-- =====================================================================
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Seul administrateur : le compte Supabase confirmé admin@arm-mali.org.
create function private.est_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and u.email = 'admin@arm-mali.org'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.est_admin() from public, anon;
grant execute on function private.est_admin() to authenticated;

-- ---------- Formulaires publics ----------
create table public.adhesions (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(btrim(nom)) between 1 and 80),
  prenom text not null check (char_length(btrim(prenom)) between 1 and 80),
  tel text not null check (char_length(btrim(tel)) between 1 and 30),
  email text not null default '' check (char_length(email) <= 120),
  profession text not null default '' check (char_length(profession) <= 80),
  pays text not null default '' check (char_length(pays) <= 60),
  region text not null default '' check (char_length(region) <= 60),
  cercle text not null default '' check (char_length(cercle) <= 60),
  quartier text not null default '' check (char_length(quartier) <= 80),
  message text not null default '' check (char_length(message) <= 1000),
  statut text not null default 'en attente' check (statut in ('en attente','validé','refusé')),
  created_at timestamptz not null default now()
);
create table public.dons (
  id uuid primary key default gen_random_uuid(),
  montant numeric(10,2) not null check (montant > 0 and montant <= 100000),
  methode text not null check (methode in ('carte','mobile_money','virement_bms')),
  nom text not null default '' check (char_length(nom) <= 80),
  contact text not null default '' check (char_length(contact) <= 80),
  reference text not null default '' check (char_length(reference) <= 40),
  statut text not null default 'en attente' check (statut in ('en attente','confirmé')),
  confirme_le timestamptz,
  created_at timestamptz not null default now()
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(btrim(nom)) between 1 and 80),
  email text not null default '' check (char_length(email) <= 120),
  sujet text not null default '' check (char_length(sujet) <= 120),
  message text not null check (char_length(btrim(message)) between 1 and 3000),
  lu boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.chat (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (char_length(btrim(nom)) between 1 and 40),
  message text not null check (char_length(btrim(message)) between 1 and 500),
  created_at timestamptz not null default now()
);

-- ---------- Contenu publié par l'administrateur ----------
create table public.actualites (
  id uuid primary key default gen_random_uuid(),
  titre text not null, date text not null default '', image text not null default '',
  lien_visio text not null default '', lieu text not null default '', contenu text not null default '',
  created_at timestamptz not null default now()
);
create table public.medias (
  id uuid primary key default gen_random_uuid(),
  url text not null, chemin text not null, nom text not null default '',
  taille_originale bigint, taille_compressee bigint,
  created_at timestamptz not null default now()
);
create table public.armtv_videos (
  id uuid primary key default gen_random_uuid(),
  titre text not null, theme text not null default '', ordre integer not null default 0,
  duree numeric not null default 0, url_video text not null, plateforme text not null default 'fichier',
  miniature text not null default '', description text not null default '',
  galerie boolean not null default true, armtv boolean not null default true,
  statut text not null default 'en attente' check (statut in ('en attente','approuvé','refusé')),
  created_at timestamptz not null default now()
);
create table public.contenu      (id text primary key, donnees jsonb not null default '{}');
create table public.armtv_config (id text primary key, donnees jsonb not null default '{}');

-- ---------- Statistiques : calculées par la base, jamais par le visiteur ----------
create table public.compteurs (
  id text primary key, adhesions integer not null default 0,
  dons_total numeric not null default 0, messages integer not null default 0
);
insert into public.compteurs (id) values ('global');

create function private.maj_compteurs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'adhesions' then
    update public.compteurs set adhesions = (select count(*) from public.adhesions) where id = 'global';
  elsif tg_table_name = 'messages' then
    update public.compteurs set messages = (select count(*) from public.messages) where id = 'global';
  else
    update public.compteurs set dons_total =
      (select coalesce(sum(montant), 0) from public.dons where statut = 'confirmé') where id = 'global';
  end if;
  return null;
end $$;
revoke all on function private.maj_compteurs() from public, anon, authenticated;
create trigger compteur_adhesions after insert or delete on public.adhesions for each statement execute function private.maj_compteurs();
create trigger compteur_messages  after insert or delete on public.messages  for each statement execute function private.maj_compteurs();
create trigger compteur_dons after insert or update or delete on public.dons for each statement execute function private.maj_compteurs();

-- ---------- Index ----------
create index on public.adhesions (created_at desc, id desc);
create index on public.dons (created_at desc, id desc);
create index on public.messages (created_at desc, id desc);
create index on public.chat (created_at desc, id desc);
create index on public.actualites (created_at desc, id desc);
create index on public.medias (created_at desc, id desc);
create index on public.armtv_videos (created_at desc, id desc);

-- ---------- Droits et sécurité (RLS) ----------
revoke all on all tables in schema public from anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['adhesions','dons','messages','chat','actualites','medias','armtv_videos','contenu','armtv_config','compteurs'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array['adhesions','dons','messages','chat','actualites','medias','armtv_videos','contenu','armtv_config'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select private.est_admin()))', t);
    execute format('create policy admin_update on public.%I for update to authenticated using ((select private.est_admin())) with check ((select private.est_admin()))', t);
    execute format('create policy admin_delete on public.%I for delete to authenticated using ((select private.est_admin()))', t);
  end loop;
  -- Données personnelles : lisibles par l'administrateur seulement
  foreach t in array array['adhesions','dons','messages'] loop
    execute format('create policy admin_lecture on public.%I for select to authenticated using ((select private.est_admin()))', t);
  end loop;
  -- Contenu public
  foreach t in array array['chat','actualites','contenu','armtv_config','compteurs'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy lecture_publique on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;
create policy admin_lecture on public.medias for select to authenticated using ((select private.est_admin()));
grant select on public.armtv_videos to anon;
create policy lecture_publiees on public.armtv_videos for select to anon using (statut = 'approuvé');
create policy lecture_admin on public.armtv_videos for select to authenticated
  using (statut = 'approuvé' or (select private.est_admin()));

-- Un visiteur ne peut remplir QUE ces colonnes (ni statut, ni date)
grant insert (nom, prenom, tel, email, profession, pays, region, cercle, quartier, message) on public.adhesions to anon;
grant insert (montant, methode, nom, contact, reference) on public.dons to anon;
grant insert (nom, email, sujet, message) on public.messages to anon;
grant insert (nom, message) on public.chat to anon;
create policy envoi_public on public.adhesions for insert to anon with check (statut = 'en attente');
create policy envoi_public on public.dons      for insert to anon with check (statut = 'en attente');
create policy envoi_public on public.messages  for insert to anon with check (lu = false);
create policy envoi_public on public.chat      for insert to anon with check (true);

-- ---------- Temps réel ----------
alter publication supabase_realtime add table
  public.chat, public.actualites, public.messages, public.contenu, public.armtv_config, public.compteurs;

-- ---------- Photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medias', 'medias', true, 5242880, array['image/jpeg','image/png','image/webp']);
create policy medias_admin_lecture on storage.objects for select to authenticated using (bucket_id = 'medias' and (select private.est_admin()));
create policy medias_admin_ajout   on storage.objects for insert to authenticated with check (bucket_id = 'medias' and (select private.est_admin()));
create policy medias_admin_suppr   on storage.objects for delete to authenticated using (bucket_id = 'medias' and (select private.est_admin()));
