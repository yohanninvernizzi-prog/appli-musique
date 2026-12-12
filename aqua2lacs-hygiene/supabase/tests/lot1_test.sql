-- ════════════════════════════════════════════════════════════════════
--  Tests des règles de la base (lot 1 du panel).
--  À lancer UNIQUEMENT sur une base de test locale où schema.sql est installé
--  (rôles anon / authenticated simulés). Tout est annulé à la fin (ROLLBACK).
--
--    psql -v ON_ERROR_STOP=1 -d <base_de_test> -f supabase/tests/lot1_test.sql
--
--  Chaque vérification qui échoue arrête le script avec un message explicite.
-- ════════════════════════════════════════════════════════════════════

begin;

-- Préparation : un responsable et deux agents.
set local a2l.purge = 'on';
delete from public.completions; delete from public.sheets; delete from public.deletions;
delete from public.agents; delete from public.admins;
insert into public.admins values ('00000000-0000-0000-0000-0000000000aa');
insert into public.tasks (id, name, zone_id, moment_id) values ('tt1', 'Tâche test', 'z', 'm')
  on conflict (id) do nothing;
set local a2l.purge = '';

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000aa"}', true);
set local role authenticated;
select public.admin_save_agent('m1', 'Marie', 'Dupont', true, '1111');
select public.admin_save_agent('p1', 'Paul', 'Martin', true, '2222');
reset role;

create temp table r (name text, ok boolean, detail text);
grant all on r to anon, authenticated;

-- ── Dates contrôlées par le serveur ──
set local role anon;
insert into r select 'fiche datée de 60 jours refusée',
  (x->'results'->0->>'outcome') = 'date', x::text
  from (select public.agent_sync('m1', '1111', jsonb_build_array(jsonb_build_object('kind', 'sheet', 'row',
    jsonb_build_object('id', 'old', 'agent_id', 'm1', 'day', current_date - 60, 'started_at', now() - interval '60 days')))) x) q;

insert into r select 'fiche du jour acceptée',
  (x->'results'->0->>'outcome') = 'ok', x::text
  from (select public.agent_sync('m1', '1111', jsonb_build_array(jsonb_build_object('kind', 'sheet', 'row',
    jsonb_build_object('id', 's1', 'agent_id', 'm1', 'day', current_date, 'started_at', now())))) x) q;

insert into r select 'validation hors du jour de la fiche refusée',
  (x->'results'->0->>'outcome') = 'date', x::text
  from (select public.agent_sync('m1', '1111', jsonb_build_array(jsonb_build_object('kind', 'completion', 'row',
    jsonb_build_object('id', 'cbad', 'task_id', 'tt1', 'due_date', current_date - 30, 'done_date', current_date - 30,
                       'status', 'done', 'agent_id', 'm1', 'at', now() - interval '30 days', 'sheet_id', 's1')))) x) q;

insert into r select 'validation du jour acceptée',
  (x->'results'->0->>'outcome') = 'ok', x::text
  from (select public.agent_sync('m1', '1111', jsonb_build_array(jsonb_build_object('kind', 'completion', 'row',
    jsonb_build_object('id', 'c1', 'task_id', 'tt1', 'due_date', current_date, 'done_date', current_date,
                       'status', 'done', 'agent_id', 'm1', 'at', now(), 'sheet_id', 's1',
                       'comment', 'commentaire privé', 'duration_sec', 120)))) x) q;
reset role;

-- L'heure de création ne doit pas être réécrite à l'envoi ; l'heure d'envoi serveur est notée.
create temp table before_send as select received_at from public.sheets where id = 's1';
select pg_sleep(0.05);
set local role anon;
select public.agent_sync('m1', '1111', jsonb_build_array(jsonb_build_object('kind', 'sheet', 'row',
  jsonb_build_object('id', 's1', 'agent_id', 'm1', 'day', current_date, 'started_at', now(), 'sent_at', now(),
                     'initials', 'MD'))));
reset role;
insert into r select 'envoi : heure serveur notée, création non réécrite',
  s.sent_received_at is not null and s.received_at = b.received_at, s.sent_received_at::text
  from public.sheets s, before_send b where s.id = 's1';

-- ── Données des collègues ──
set local role anon;
insert into r select 'chargement : date lointaine ramenée à aujourd''hui',
  jsonb_array_length(x->'completions') >= 1, (x->'completions')::text
  from (select public.agent_pull('p1', '2222', current_date - 90) x) q;
insert into r select 'chargement : ni commentaire ni durée d''un collègue',
  not (x->'completions'->0 ? 'comment') and not (x->'completions'->0 ? 'duration_sec'), (x->'completions'->0)::text
  from (select public.agent_pull('p1', '2222', current_date) x) q;
insert into r select 'chargement : ses propres données restent complètes',
  (x->'completions'->0->>'comment') = 'commentaire privé', (x->'completions'->0)::text
  from (select public.agent_pull('m1', '1111', current_date) x) q;
reset role;

-- ── Profil désactivé : il ne peut plus se connecter, mais peut envoyer ce qu'il avait fait ──
set local role anon;
select public.agent_sync('p1', '2222', jsonb_build_array(jsonb_build_object('kind', 'sheet', 'row',
  jsonb_build_object('id', 's2', 'agent_id', 'p1', 'day', current_date, 'started_at', now()))));
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000aa"}', true);
set local role authenticated;
select public.admin_save_agent('p1', 'Paul', 'Martin', false, null);
reset role;
set local role anon;
insert into r select 'profil désactivé : connexion refusée',
  (public.agent_login('p1', '2222')->>'error') = 'bad_pin', '';
insert into r select 'profil désactivé : ses actions en attente sont acceptées',
  (x->'results'->0->>'outcome') = 'ok', x::text
  from (select public.agent_sync('p1', '2222', jsonb_build_array(jsonb_build_object('kind', 'completion', 'row',
    jsonb_build_object('id', 'c2', 'task_id', 'tt1', 'due_date', current_date, 'done_date', current_date,
                       'status', 'done', 'agent_id', 'p1', 'at', now(), 'sheet_id', 's2')))) x) q;
insert into r select 'code faux toujours refusé',
  (public.agent_sync('p1', '9999', '[]'::jsonb)->>'error') = 'bad_pin', '';
reset role;

-- ── Responsable : pas d'effacement en masse des fiches réelles ──
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000aa"}', true);
set local role authenticated;
do $$
begin
  perform public.admin_wipe('all', 'essai');
  insert into r values ('effacement de toutes les fiches refusé', false, 'admin_wipe(all) a été accepté');
exception when others then
  insert into r values ('effacement de toutes les fiches refusé', true, sqlerrm);
end $$;

-- ── Responsable : une fiche réelle envoyée est archivée, pas supprimée ──
select public.admin_delete_sheet('s1', 'fiche d''essai');
reset role;
insert into r select 'fiche réelle archivée et conservée',
  archived_at is not null and archived_reason = 'fiche d''essai'
  and (select count(*) from public.completions where sheet_id = 's1') = 1, archived_at::text
  from public.sheets where id = 's1';
insert into r select 'journal : archivage avec auteur et fiche',
  scope = 'archive' and sheet_id = 's1' and deleted_by = '00000000-0000-0000-0000-0000000000aa', scope
  from public.deletions where sheet_id = 's1';
set local role anon;
insert into r select 'validations d''une fiche archivée exclues du chargement',
  not exists (select 1 from jsonb_array_elements(x->'completions') e where e->>'id' = 'c1'), (x->'completions')::text
  from (select public.agent_pull('m1', '1111', current_date) x) q;
reset role;

-- Une fiche archivée reste verrouillée pour toute modification directe.
do $$
begin
  update public.sheets set comment = 'modifié' where id = 's1';
  insert into r values ('fiche archivée non modifiable', false, 'modification acceptée');
exception when others then
  insert into r values ('fiche archivée non modifiable', true, sqlerrm);
end $$;

-- Motif obligatoire.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000aa"}', true);
set local role authenticated;
do $$
begin
  perform public.admin_delete_sheet('s2', '');
  insert into r values ('archivage sans motif refusé', false, 'accepté sans motif');
exception when others then
  insert into r values ('archivage sans motif refusé', true, sqlerrm);
end $$;
reset role;

-- ── Bilan ──
select (case when ok then 'OK   ' else 'ÉCHEC' end) || ' ' || name || case when ok then '' else '  → ' || detail end
  from r;
do $$
declare n int;
begin
  select count(*) into n from r where not ok;
  if n > 0 then raise exception '% test(s) en échec', n; end if;
  raise notice 'Tous les tests de la base passent (%).', (select count(*) from r);
end $$;

rollback;
