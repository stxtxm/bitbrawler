# Migration : colonnes manquantes de `characters` (ascension + compteurs + boss abyssal)

Cible : **`bhbpvbfvuayafygdrbgb`** (base de référence, cf. `src/config/supabase.ts`).
À exécuter dans **Supabase Dashboard > SQL Editor > New Query** — jamais par un agent.

## Changement
- Table : `characters`
- Colonnes : `ascension_level` (`INTEGER NOT NULL DEFAULT 0`), `monster_kills` (`JSONB DEFAULT '{}'`),
  `monster_encounters` (`JSONB DEFAULT '{}'`), `abyssal_boss_progress` (`JSONB`, nullable)

## Pourquoi
Vérifié en lecture seule le 2026-12-17 (`select=<col>&limit=0` → `42703 column ... does not exist`) :
ces quatre colonnes sont absentes de la base de référence alors que le code les envoie —
`ascension_level` dans le payload de création (`convertToSupabase`), ce qui faisait échouer
toute création de personnage avec `PGRST204` (« DATABASE SCHEMA MISMATCH »).

La PR #1967 rend les écritures résilientes (retry sans la colonne optionnelle absente) :
le jeu fonctionne sans la migration, mais `ascension_level` et les compteurs ne sont
persistés que si les colonnes existent.

## Commande SQL
```sql
ALTER TABLE characters ADD COLUMN IF NOT EXISTS ascension_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE characters ADD COLUMN IF NOT EXISTS monster_kills JSONB DEFAULT '{}'::jsonb;
ALTER TABLE characters ADD COLUMN IF NOT EXISTS monster_encounters JSONB DEFAULT '{}'::jsonb;
ALTER TABLE characters ADD COLUMN IF NOT EXISTS abyssal_boss_progress JSONB;
NOTIFY pgrst, 'reload schema';
```

## Notes
- `IF NOT EXISTS` : ré-exécutable sans erreur. Aucun downtime : table vide au 2026-12-17,
  sinon les lignes existantes reçoivent les valeurs par défaut.
- Vérification API (anon, comme le fait l'app) :
  `curl -s '<project>/rest/v1/characters?select=ascension_level,monster_kills,monster_encounters,abyssal_boss_progress&limit=0' -H 'apikey: <anon>'`
  → doit renvoyer `[]` et non `42703`.
