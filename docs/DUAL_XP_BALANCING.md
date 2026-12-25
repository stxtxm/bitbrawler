# Dual XP — règles d'équilibrage

## Valeurs calibrées (issue #1920, verrouillées par `src/test/unit/dualXpCalculators.test.ts`)

| Paramètre | Valeur | Rôle |
|---|---|---|
| `ACTIVE_XP_MULTIPLIER` | `1` | gain de base des combats PvP/PvE/boss |
| `PASSIVE_XP_MULTIPLIER` | `0.3` | gain de base de l'XP idle/offline |
| `MAX_PASSIVE_RATIO` | `2` | l'XP passive ne dépasse jamais 2× l'XP active |
| `SYNERGY_BONUS` | `0.2` | plafond du bonus de synergie (+20 %) |
| `SYNERGY_PER_ACTIVE_FIGHT` | `0.05` | +5 % par combat actif récent |
| `SYNERGY_FIGHTS_CAP` | `4` | 4 combats suffisent au bonus maximal |
| `STREAK_MULTIPLIER` | `1.1` | +10 % par victoire consécutive |
| `STREAK_CAP` | `10` | plafond de la série |

Invariants vérifiés par les tests : le gain passif par unité reste inférieur au gain actif, même en synergie maximale (`0.36 < 1`), le ratio passif/actif reste borné à 2 après plafonnage, et les entrées invalides (négatives, `NaN`, `Infinity`) sont neutralisées.

## Monitoring en production

`npm run qa:analyze` produit le bloc `dual_xp` dans `qa/analysis-latest.json` et une ligne dans le rapport console :

- `active_xp` : XP des combats enregistrés par le harnais QA ;
- `passive_xp` : XP idle **observée** par le harnais pendant les runs ;
- `passive_to_active_ratio` : ratio passif observé / actif, `null` si aucune XP active n'est capturée ;
- `ratio_breached` : vrai uniquement si de l'XP active existe **et** si le passif **observé** dépasse `MAX_PASSIVE_RATIO` ;
- `classification` : `empty`, `no-signal`, `active-dominant`, `balanced` ou `passive-dominant`, calculée sur la même paire observée ;
- `lifetime_passive_xp` : passif observé + XP non attribuée aux combats (mêmes briques que `xp_accounting`) ;
- `lifetime_idle_share_pct` : part passive du cumul vie entière, **indicative** : elle inclut l'idle hors-ligne crédité entre deux runs et ne sert jamais de verdict de cap.

Le verdict de cap ne lit que la session observée : `xp_unaccounted` contient par construction l'idle hors-ligne accumulé entre deux runs (plusieurs heures d'écart), donc le comparer à un cap par session le ferait déborder pour toujours. Le cumul reste exposé via `lifetime_*` pour suivre la tendance. Les suggestions de rééquilibrage ne lisent **que les 30 derniers runs** et exigent au moins 5 runs avec données et de l'XP active capturée. Un signal `no-signal` (passif observé présent, XP active absente) est un défaut de capture QA (champs `xp: null` sur les combats), pas un signal de balance : aucune suggestion n'est émise.

Deux signaux automatiques sont émis par `dualXpBalanceSuggestions` sur la fenêtre récente :

- `passive-dominant` (`ratio > MAX_PASSIVE_RATIO`) → le passif écrase la boucle active ; premier levier `PASSIVE_XP_MULTIPLIER` par pas de `0.05` sans descendre sous `0.2`.
- `active-dominant` (`ratio < 1 / MAX_PASSIVE_RATIO`, soit `< 0.5`) → la progression passive devient marginale ; réaugmenter `PASSIVE_XP_MULTIPLIER` par pas de `0.05` sans dépasser `0.4`.

La bande `[0.5, 2]` (`balanced`) n'émet aucune suggestion : c'est la zone cible, aucun multiplicateur n'est à ajuster.

## Protocole de décision

1. **`classification === 'no-signal'`** → corriger la capture QA des XP de combat ; ne toucher à aucun multiplicateur.
2. **`ratio_breached` avec XP active capturée** → le passif écrase la boucle active. Premier levier : `PASSIVE_XP_MULTIPLIER`, par pas de `0.05` sans descendre sous `0.2`.
3. **`classification === 'active-dominant'`** (ratio < 0,5) → la progression passive devient marginale. Réaugmenter `PASSIVE_XP_MULTIPLIER` par pas de `0.05` sans dépasser `0.4`.
4. **Synergie insuffisante** → ajuster `SYNERGY_PER_ACTIVE_FIGHT` ou `SYNERGY_FIGHTS_CAP`, jamais les deux à la fois, et vérifier que `CAP × PER_FIGHT >= SYNERGY_BONUS`.
5. **`MAX_PASSIVE_RATIO`** reste à `2` : c'est la garantie joueur issue de #1920. Ne le modifier qu'avec une décision explicite changement de design.

Après chaque ajustement : attendre les runs QA suivants (au moins 5 runs avec XP active capturée) avant un second levier. Un seul levier par issue et par fenêtre de mesure.

## Bilan QA #1929 (tests et calibrage)

Mesure sur `qa/stats.json` : `active_xp = 28471`, `passive_xp` observée `= 38114`, ratio `1.34`, `classification = balanced`, `ratio_breached = false`, part idle vie entière `98.5 %` (indicative, hors-ligne inclus). Le ratio observé tombe dans la bande cible `[0.5, 2]` et la fenêtre récente n'émet aucun signal de rééquilibrage : **les multiplicateurs calibrés en #1920 restent inchangés**. Le plafond `MAX_PASSIVE_RATIO = 2` n'est jamais atteint par la boucle active ; la part idle vie entière élevée provient de l'offline crédité entre les runs (`xp_unaccounted`) et ne doit pas déclencher de baisse du gain passif.

Garde-fous ajoutés : `src/test/unit/dualXpCalculators.test.ts` (calculateurs et cas limites), `src/test/unit/dualXpIntegration.test.ts` (combat réel + idle), `src/test/unit/dualXpMonitoring.test.ts` (signaux de monitoring et bilan QA), `src/test/unit/xpCurveSync.test.ts` (miroir client/serveur `api/idle-processor`).

## Où intervenir

- Multiplicateurs et plafonds : `src/config/dualXPConfig.ts`.
- Formules et garde-fous numériques : `src/utils/dualXpUtils.ts`.
- Seuils de monitoring et suggestion : `scripts/analyze-qa-stats.ts` (`computeDualXpBalance`, `dualXpBalanceSuggestions`).
- Tests de non-régression : `src/test/unit/dualXp.test.ts`, `dualXpCalculators.test.ts`, `dualXpIntegration.test.ts`, `dualXpMonitoring.test.ts`.

Aucune modification de courbe n'exige de migration de base de données. La session Dual XP
(active/passive/synergies) est persistée sur `characters.dual_xp` (JSONB, migration
`supabase/migrations/20261217_add_dual_xp_column.md`) avec repli `localStorage` tant que la
colonne n'est pas créée. Si une courbe d'essence idle est modifiée ultérieurement, répercuter
le changement dans `api/idle-processor` (`SELECT_COLUMNS` et `calculateIdleEssence`).
