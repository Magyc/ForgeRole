-- =====================================================================
--  Site de TEST seulement : ajouts au jeu de données, sans remise à zéro.
--  Joué à chaque publication sur la branche test ; chaque bloc ne sert qu'une fois par version
--  du jeu de données (la marque « complement_… » retient la version), les essais faits ensuite sont gardés.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
-- PAF solidaire sur Valmont : 65 € pour 3 personnes. Inès a payé 110 € (15 € de plus que le prix),
-- Hugo a la PAF solidaire à 65 €, une troisième personne attend une proposition de l'orga.
do $$
declare
  g constant uuid := 'b0000000-0000-4000-8000-000000000001';
  u constant text := 'a0000000-0000-4000-8000-0000000000';
  jeu text := (select valeur from public.forge_secrets where cle = 'donnees_test_version');
begin
  if jeu is null then
    raise exception 'Base sans données fictives : refusé.';
  end if;
  if exists (select 1 from public.forge_secrets where cle = 'complement_solidaire' and valeur = jeu) then
    return;
  end if;
  update public.gns set modules = coalesce(modules, '{}') || '{"solidaire": true, "paiements": true}', solidaire_prix = 65, solidaire_places = 3
    where id = g;
  update public.paiements set montant_du = 95, montant_paye = 110 where gn_id = g and user_id = (u || '04')::uuid;
  update public.paiements set montant_du = 65, montant_paye = 50, note = 'Reste 15 € à payer sur place', solidaire_statut = 'accepte', solidaire_prix = 65
    where gn_id = g and user_id = (u || '05')::uuid;
  update public.paiements set montant_du = null, montant_paye = 0, solidaire_statut = 'demande', solidaire_prix = null
    where gn_id = g and user_id = (u || '06')::uuid;
  insert into public.forge_secrets (cle, valeur) values ('complement_solidaire', jeu) on conflict (cle) do update set valeur = excluded.valeur;
end $$;
commit;
