# Migration : ajouter la colonne `active_xp` à `characters`

Cible : **`bhbpvbfvuayafygdrbgb`** (base de référence, cf. `src/config/supabase.ts`).
Issue : **#2055** (campagne Active XP System **#2051**, dépend de **#2052**).
À exécuter dans **Supabase Dashboard > SQL Editor > New Query** — jamais par un agent.

## Changement
- Table : `characters`
- Colonne : `active_xp`
- Type : `INTEGER`
- Défaut : `0`
- Nullable : non (`NOT NULL`)

## Pourquoi
Le système Active XP (#2051) persiste l'XP cumulée des combats actifs (PvP/PvE)
séparément des gains idle, afin de rendre la contribution du joueur visible et
de piloter les jalons cosmétiques. `active_xp` démarre à `0` pour tous les
personnages existants : aucune réécriture de données n'est nécessaire.

## Commande SQL
```sql
ALTER TABLE characters ADD COLUMN IF NOT EXISTS active_xp INTEGER NOT NULL DEFAULT 0;
NOTIFY pgrst, 'reload schema';
```

## Notes
- `IF NOT EXISTS` : ré-exécutable sans erreur.
- `NOT NULL DEFAULT 0` : contrainte de non-null et rétrocompatibilité — les
  lignes existantes reçoivent `0` automatiquement, sans downtime.
- `NOTIFY pgrst, 'reload schema'` : recharge le schéma PostgREST sans redémarrage.
- Aucune migration de données requise ; le code existant reste fonctionnel
  avant comme après l'exécution (champ optionnel côté typage, valeurs par défaut).
- Vérification : `SELECT count(*) FROM characters WHERE active_xp <> 0;`
- Vérification API (anon, comme le fait l'app) :
  `curl -s '<project>/rest/v1/characters?select=active_xp&limit=0' -H 'apikey: <anon>'`
  → doit renvoyer `[]` et non `42703`.
