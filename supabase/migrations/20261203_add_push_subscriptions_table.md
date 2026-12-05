# Migration : table `push_subscriptions` (Idle Cap Ping)

Cible : **`bhbpvbfvuayafygdrbgb`** (base de référence, cf. `src/config/supabase.ts`).
À exécuter dans **Supabase Dashboard > SQL Editor > New Query** — jamais par un agent.

## Changement
- Table : `push_subscriptions` (nouvelle)
- Colonnes :
  - `id` — `UUID` — identifiant, défaut `gen_random_uuid()`
  - `character_id` — `UUID` — référence `characters(id)`, `ON DELETE CASCADE`, non null
  - `subscription_token` — `TEXT` — token/endpoint de subscription Web Push, non null
  - `opt_in_status` — `BOOLEAN` — opt-in explicite du joueur, non null, défaut `false`
  - `created_at` — `TIMESTAMPTZ` — défaut `now()`
  - `updated_at` — `TIMESTAMPTZ` — défaut `now()`
- Clé primaire : `id`
- Contrainte d'unicité : `(character_id, subscription_token)`
- Index : `(character_id)`, `(opt_in_status)`

## Pourquoi
Support des notifications Web Push pour la feature Idle Cap Ping (#1139) : avertir
le joueur quand le plafond d'accrual idle est atteint ou quand la lootbox
quotidienne est disponible. Une ligne par appareil/subscription, opt-in explicite,
sans spam (1 ping max/jour côté applicatif).

Cette migration prépare uniquement le schéma ; la logique d'envoi, la détection
de cap et l'UI opt-in sont traitées dans les sous-issues de la campagne.

## Commande SQL
```sql
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
  subscription_token TEXT NOT NULL,
  opt_in_status BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (character_id, subscription_token)
);

CREATE INDEX IF NOT EXISTS push_subscriptions_character_id_idx
  ON push_subscriptions (character_id);

CREATE INDEX IF NOT EXISTS push_subscriptions_opt_in_status_idx
  ON push_subscriptions (opt_in_status);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_subscriptions_anon_select ON push_subscriptions;
CREATE POLICY push_subscriptions_anon_select ON push_subscriptions
  FOR SELECT USING (true);

DROP POLICY IF EXISTS push_subscriptions_anon_insert ON push_subscriptions;
CREATE POLICY push_subscriptions_anon_insert ON push_subscriptions
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS push_subscriptions_anon_update ON push_subscriptions;
CREATE POLICY push_subscriptions_anon_update ON push_subscriptions
  FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS push_subscriptions_anon_delete ON push_subscriptions;
CREATE POLICY push_subscriptions_anon_delete ON push_subscriptions
  FOR DELETE USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE push_subscriptions TO anon, authenticated, service_role;
```

## Notes
- `IF NOT EXISTS` / `DROP POLICY IF EXISTS` : ré-exécutable sans erreur.
- Aucun downtime : table neuve, aucune donnée existante touchée.
- `opt_in_status` vaut `false` par défaut : aucun envoi sans opt-in explicite.
- `ON DELETE CASCADE` : suppression du personnage nettoie ses subscriptions.
- `subscription_token` stocke le token/endpoint Web Push ; la structure exacte du
  payload (endpoint + clés p256dh/auth) pourra être portée par cette colonne
  (JSON sérialisé) ou affinée par une migration ultérieure si nécessaire.
- Le code applicatif doit rester fonctionnel sans cette table tant que la
  migration n'a pas été exécutée (feature flag / détection d'absence de table).
- Vérification :
  `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_name = 'push_subscriptions' ORDER BY ordinal_position;`
- Vérification API (anon) :
  `curl -s '<project>/rest/v1/push_subscriptions?select=id&limit=1' -H 'apikey: <anon>'`
  doit renvoyer `[]` (et non 404/42703).
