# Migration : RPC `apply_idle_updates` (idle cron en une seule requête)

Cible : **`bhbpvbfvuayafygdrbgb`** (base de référence, cf. `src/config/supabase.ts`).
À exécuter dans **Supabase Dashboard > SQL Editor > New Query** — jamais par un agent.

## Changement
- Fonction : `public.apply_idle_updates(p_updates JSONB)` — `EXPLAIN ANALYZE` inutile, elle est en `VOLATILE`
- Entrée : tableau JSON, une entrée par personnage, `id` + `expected_last_check` + colonnes `characters` à écrire
- Retour : `INTEGER` — nombre de lignes réellement écrites
- Sécurité : `SECURITY DEFINER`, propriétaire `postgres`, `SET search_path = pg_catalog, public`
- Exécution : réservée à `service_role` (le worker cron et l'appel on-demand partagent la clé serveur) ; `anon` et `authenticated` sont explicitement révoqués

## Pourquoi — quota Logs Ingest (Supabase)

Le cron `POST /api/idle-processor` traitait chaque personnage inactif avec **2 requêtes REST**
(SELECT anti-conflit `last_idle_check` + UPDATE) plus 1 SELECT des candidats. Avec 415 personnages
éligibles sur 12 min et un cron à la minute, ce sont ~73 000 requêtes REST/jour, et **chaque
requête = une ligne de log API gateway** (Logs Ingest : 1 GB inclus sur le plan Free).

La simulation (`simulateIdleGains`) reste en TypeScript : aucune formule de jeu n'est dupliquée
en SQL, le gain reste identique au chemin on-demand. La fonction ne fait qu'appliquer des lignes
déjà calculées, en une seule transaction.

L'anti-conflit est conservé : la clause `WHERE c.last_idle_check IS NOT DISTINCT FROM (u.expected_last_check)::timestamptz`
refuse la ligne si un appel on-demand a déjà mis à jour `last_idle_check` entre la lecture et
l'écriture. Le comportement est donc exactement celui d'aujourd'hui, sans le N+1.

## Commande SQL
```sql
CREATE OR REPLACE FUNCTION public.apply_idle_updates(p_updates jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  applied integer := 0;
BEGIN
  IF p_updates IS NULL
     OR jsonb_typeof(p_updates) <> 'array'
     OR jsonb_array_length(p_updates) = 0 THEN
    RETURN 0;
  END IF;

  WITH payload AS (
    SELECT u.id, u.expected_last_check, u.fields
    FROM (
      SELECT
        (elem ->> 'id') AS id,
        elem ->> 'expected_last_check' AS expected_last_check,
        elem - 'id' - 'expected_last_check' AS fields
      FROM jsonb_array_elements(p_updates) AS elem
    ) AS u
    WHERE u.id IS NOT NULL
      AND (u.fields - 'last_idle_check') <> '{}'::jsonb
  ),
  updated AS (
    UPDATE public.characters AS c
    SET stat_points = COALESCE((p.fields ->> 'stat_points')::integer, c.stat_points),
        experience = COALESCE((p.fields ->> 'experience')::integer, c.experience),
        level = COALESCE((p.fields ->> 'level')::integer, c.level),
        hp = COALESCE((p.fields ->> 'hp')::integer, c.hp),
        max_hp = COALESCE((p.fields ->> 'max_hp')::integer, c.max_hp),
        strength = COALESCE((p.fields ->> 'strength')::integer, c.strength),
        vitality = COALESCE((p.fields ->> 'vitality')::integer, c.vitality),
        dexterity = COALESCE((p.fields ->> 'dexterity')::integer, c.dexterity),
        luck = COALESCE((p.fields ->> 'luck')::integer, c.luck),
        intelligence = COALESCE((p.fields ->> 'intelligence')::integer, c.intelligence),
        focus = COALESCE((p.fields ->> 'focus')::integer, c.focus),
        idle_streak = COALESCE((p.fields ->> 'idle_streak')::integer, c.idle_streak),
        idle_max_streak = COALESCE((p.fields ->> 'idle_max_streak')::integer, c.idle_max_streak),
        idle_total_kills = COALESCE((p.fields ->> 'idle_total_kills')::integer, c.idle_total_kills),
        idle_total_xp = COALESCE((p.fields ->> 'idle_total_xp')::integer, c.idle_total_xp),
        essence = COALESCE((p.fields ->> 'essence')::double precision, c.essence),
        idle_boost_until = COALESCE((p.fields ->> 'idle_boost_until')::timestamptz, c.idle_boost_until),
        idle_boost_mult = COALESCE((p.fields ->> 'idle_boost_mult')::double precision, c.idle_boost_mult),
        last_daily_essence_claim = COALESCE(p.fields ->> 'last_daily_essence_claim', c.last_daily_essence_claim),
        companion = COALESCE(p.fields -> 'companion', c.companion),
        last_idle_check = COALESCE((p.fields ->> 'last_idle_check')::timestamptz, c.last_idle_check)
    FROM payload AS p
    WHERE c.id = p.id::uuid
      AND c.last_idle_check IS NOT DISTINCT FROM (p.expected_last_check)::timestamptz
    RETURNING 1
  )
  SELECT count(*) INTO applied FROM updated;

  RETURN applied;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_idle_updates(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_idle_updates(jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_idle_updates(jsonb) TO service_role;
```

## Notes
- Ré-exécutable : `CREATE OR REPLACE FUNCTION` + `REVOKE/GRANT` idempotents.
- Aucun downtime, aucune colonne ajoutée, aucune donnée réécrite.
- Code déjà déployé et fonctionnel sans cette migration : `api/idle-processor.ts` détecte
  `PGRST202` / `42883` et retombe sur la boucle SELECT+UPDATE par personnage (`mode: 'legacy'`).
  La réponse JSON passe à `mode: 'batch'` dès que la fonction existe, sans redéploiement.
- Une ligne refusée (`last_idle_check` modifié par un appel on-demand) est simplement ignorée :
  le cron ne peut pas écraser des gains déjà appliqués.
- `essence` est en `double precision` (cf. `MIGRATION_STATUS.md`) : le cast `::double precision` évite tout arrondi.
- Ordre recommandé : exécuter cette migration **puis** vérifier sur le prochain run cron
  (`2026-…T…Z`, toutes les 12 min) que la réponse contient `mode: 'batch'`.
- Vérification :
  `SELECT proname, prosecdef FROM pg_proc WHERE proname = 'apply_idle_updates';`
- Vérification API (service_role, depuis GitHub Actions ou en local avec `.env`) :
  `curl -s '<project>/rest/v1/rpc/apply_idle_updates' -H 'apikey: <service_role>' -H 'Content-Type: application/json' -d '{"p_updates": []}'` doit renvoyer `0`.