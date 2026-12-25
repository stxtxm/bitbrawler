# Migration : colonne `dual_xp` (session Dual XP)

Cible : **`bhbpvbfvuayafygdrbgb`** (base de référence, cf. `src/config/supabase.ts`).
À exécuter dans **Supabase Dashboard > SQL Editor > New Query** — jamais par un agent.

## Changement
- Table : `characters`
- Colonne : `dual_xp`
- Type : `JSONB`
- Défaut : `NULL`
- Nullable : oui

## Commande SQL
```sql
ALTER TABLE characters ADD COLUMN IF NOT EXISTS dual_xp JSONB;
```

## Pourquoi
La session Dual XP (XP active, XP passive et état des synergies) était uniquement
conservée en `localStorage`. La colonne `dual_xp` la rattache au personnage pour
qu'elle survive à un changement d'appareil ou à un nettoyage du navigateur.

Contenu sérialisé (camelCase, tolérant aux anciennes formes) :
`{ activeXp, passiveXp, synergy: { comboStacks, lastWinAt, winStreak, harmonyElement, harmonyBonus, masteryScore, masteryFights }, updatedAt }`.

## Notes
- Code déjà déployé, fonctionnel **sans** la migration : la session reste en
  `localStorage` et l'écriture de `dual_xp` est omise automatiquement quand la
  colonne manque (`PGRST204` / `42703`, cf. `omitDualXp` dans `supabaseUtils.ts`).
- Aucun downtime : colonne nullable ajoutée à une table existante.
- `IF NOT EXISTS` : ré-exécutable sans erreur.
- Vérification : `SELECT dual_xp FROM characters LIMIT 1;` doit renvoyer `NULL`
  (ou un objet JSON) sans erreur, puis le prochain sync client écrit la session.
