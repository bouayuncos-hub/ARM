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

-- ---------- Statistiques : calculées par la base, jamais par le visiteur ----------
create table public.compteurs (
  id text primary key, adhesions integer not null default 0,
  messages integer not null default 0
);
insert into public.compteurs (id) values ('global');

create function private.maj_compteurs() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'adhesions' then
    update public.compteurs set adhesions = (select count(*) from public.adhesions) where id = 'global';
  else
    update public.compteurs set messages = (select count(*) from public.messages) where id = 'global';
  end if;
  return null;
end $$;
revoke all on function private.maj_compteurs() from public, anon, authenticated;
create trigger compteur_adhesions after insert or delete on public.adhesions for each statement execute function private.maj_compteurs();
create trigger compteur_messages  after insert or delete on public.messages  for each statement execute function private.maj_compteurs();

-- ---------- Index ----------
create index on public.adhesions (created_at desc, id desc);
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
  foreach t in array array['adhesions','messages','chat','actualites','medias','armtv_videos','contenu','compteurs'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array['adhesions','messages','chat','actualites','medias','armtv_videos','contenu'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_insert on public.%I for insert to authenticated with check ((select private.est_admin()))', t);
    execute format('create policy admin_update on public.%I for update to authenticated using ((select private.est_admin())) with check ((select private.est_admin()))', t);
    execute format('create policy admin_delete on public.%I for delete to authenticated using ((select private.est_admin()))', t);
  end loop;
  -- Données personnelles : lisibles par l'administrateur seulement
  foreach t in array array['adhesions','messages'] loop
    execute format('create policy admin_lecture on public.%I for select to authenticated using ((select private.est_admin()))', t);
  end loop;
  -- Contenu public
  foreach t in array array['chat','actualites','contenu','compteurs'] loop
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
grant insert (nom, email, sujet, message) on public.messages to anon;
grant insert (nom, message) on public.chat to anon;
create policy envoi_public on public.adhesions for insert to anon with check (statut = 'en attente');
create policy envoi_public on public.messages  for insert to anon with check (lu = false);
create policy envoi_public on public.chat      for insert to anon with check (true);

-- ---------- Temps réel ----------
alter publication supabase_realtime add table
  public.chat, public.actualites, public.messages, public.contenu, public.compteurs;

-- ---------- Photos ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medias', 'medias', true, 5242880, array['image/jpeg','image/png','image/webp']);
create policy medias_admin_lecture on storage.objects for select to authenticated using (bucket_id = 'medias' and (select private.est_admin()));
create policy medias_admin_ajout   on storage.objects for insert to authenticated with check (bucket_id = 'medias' and (select private.est_admin()));
create policy medias_admin_suppr   on storage.objects for delete to authenticated using (bucket_id = 'medias' and (select private.est_admin()));

-- =====================================================================
-- A.R.M — Numéro d'adhésion unique, carte de membre, certificat, médias
-- Peut être relancé sans danger. N'efface aucune donnée.
-- =====================================================================
begin;

-- ---------- Numéro unique + codes privés ----------
create sequence if not exists private.numero_membre_seq;
create or replace function private.nouveau_code() returns text
language sql volatile set search_path = '' as $$
  select upper(substr(gen_random_uuid()::text, 1, 8) || substr(gen_random_uuid()::text, 1, 8));
$$;
revoke all on function private.nouveau_code() from public, anon, authenticated;

alter table public.adhesions add column if not exists numero text unique;
alter table public.adhesions add column if not exists valide_le timestamptz;
alter table public.adhesions add column if not exists code_suivi text unique check (code_suivi ~ '^[0-9A-Z]{16}$');
alter table public.adhesions add column if not exists code_verif text unique check (code_verif ~ '^[0-9A-Z]{16}$');

-- Le numéro est donné par la base à la première validation, puis ne change plus jamais.
create or replace function private.avant_adhesion() returns trigger
language plpgsql security definer set search_path = '' as $$
declare deja text; n bigint;
begin
  new.code_suivi := coalesce(new.code_suivi, private.nouveau_code());
  new.code_verif := coalesce(new.code_verif, private.nouveau_code());
  if tg_op = 'UPDATE' and old.numero is not null then
    new.numero := old.numero;
    new.valide_le := old.valide_le;
    return new;
  end if;
  new.numero := null;
  new.valide_le := null;
  if new.statut = 'validé' then
    select a.numero into deja from public.adhesions a
     where a.id <> new.id and a.numero is not null
       and lower(btrim(a.nom)) = lower(btrim(new.nom)) and lower(btrim(a.prenom)) = lower(btrim(new.prenom))
       and right(regexp_replace(a.tel, '\D', '', 'g'), 8) = right(regexp_replace(new.tel, '\D', '', 'g'), 8)
     limit 1;
    if deja is not null then
      raise exception 'cette personne a déjà le numéro %', deja;
    end if;
    n := nextval('private.numero_membre_seq');
    new.numero := 'ARM-' || to_char(now() at time zone 'Africa/Bamako', 'YYYY') || '-' || lpad(n::text, greatest(5, length(n::text)), '0');
    new.valide_le := now();
  end if;
  return new;
end $$;
revoke all on function private.avant_adhesion() from public, anon, authenticated;
drop trigger if exists numero_adhesion on public.adhesions;
create trigger numero_adhesion before insert or update on public.adhesions
  for each row execute function private.avant_adhesion();

-- Adhésions déjà reçues : codes pour toutes, numéro pour celles déjà validées
update public.adhesions set statut = statut where code_suivi is null or (statut = 'validé' and numero is null);
grant insert (code_suivi) on public.adhesions to anon;

-- ---------- Signature : lisible par l'administrateur seulement ----------
create table if not exists public.documents_prives (id text primary key, donnees jsonb not null default '{}');
alter table public.documents_prives enable row level security;
revoke all on public.documents_prives from anon, authenticated;
grant select, insert, update, delete on public.documents_prives to authenticated;
drop policy if exists admin_tout on public.documents_prives;
create policy admin_tout on public.documents_prives for all to authenticated
  using ((select private.est_admin())) with check ((select private.est_admin()));

-- ---------- Espace membre : uniquement avec le code privé à 16 caractères ----------
create or replace function public.espace_membre(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a public.adhesions; s jsonb;
begin
  select * into a from public.adhesions
   where code_suivi = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  if not found then return jsonb_build_object('etat', 'inconnu'); end if;
  if a.statut <> 'validé' then return jsonb_build_object('etat', a.statut, 'prenom', a.prenom); end if;
  select donnees into s from public.documents_prives where id = 'signature';
  return jsonb_build_object('etat', 'validé', 'prenom', a.prenom, 'nom', a.nom, 'numero', a.numero,
    'region', a.region, 'cercle', a.cercle, 'pays', a.pays, 'profession', a.profession,
    'valideLe', a.valide_le, 'codeVerif', a.code_verif,
    'signature', s->>'image', 'president', s->>'nom');
end $$;

-- Contrôle d'une carte (QR code) : le strict minimum, jamais le nom complet
create or replace function public.verifier_membre(p_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object('valide', true, 'numero', a.numero, 'prenom', a.prenom,
      'initiale', upper(left(btrim(a.nom), 1)), 'depuis', a.valide_le)
    from public.adhesions a
    where a.statut = 'validé' and a.code_verif = upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'))
  ), jsonb_build_object('valide', false));
$$;
revoke all on function public.espace_membre(text), public.verifier_membre(text) from public;
grant execute on function public.espace_membre(text), public.verifier_membre(text) to anon, authenticated;

-- ---------- Médias : l'administrateur choisit les photos visibles ----------
alter table public.medias add column if not exists publie boolean not null default false;
alter table public.medias add column if not exists legende text not null default '' check (char_length(legende) <= 200);
grant select (id, url, legende, publie, created_at) on public.medias to anon;
drop policy if exists lecture_publiees on public.medias;
create policy lecture_publiees on public.medias for select to anon using (publie);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', true, 52428800, array['video/mp4','video/webm']) on conflict (id) do nothing;
drop policy if exists videos_admin_lecture on storage.objects;
drop policy if exists videos_admin_ajout on storage.objects;
drop policy if exists videos_admin_suppr on storage.objects;
create policy videos_admin_lecture on storage.objects for select to authenticated using (bucket_id = 'videos' and (select private.est_admin()));
create policy videos_admin_ajout   on storage.objects for insert to authenticated with check (bucket_id = 'videos' and (select private.est_admin()));
create policy videos_admin_suppr   on storage.objects for delete to authenticated using (bucket_id = 'videos' and (select private.est_admin()));

commit;
notify pgrst, 'reload schema';
