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
- `passive_xp` : XP idle observée + XP non attribuée aux combats (mêmes briques que `xp_accounting`, #1378) ;
- `passive_to_active_ratio` : `null` si aucune XP active n'est capturée ;
- `ratio_breached` : vrai uniquement si de l'XP active existe **et** si le passif dépasse `MAX_PASSIVE_RATIO` ;
- `classification` : `empty`, `no-signal`, `active-dominant`, `balanced` ou `passive-dominant`.

Le bloc du rapport couvre toute l'histoire ; la suggestion de rééquilibrage ne lit **que les 30 derniers runs** et exige au moins 5 runs avec données. Un signal `no-signal` (passif présent, XP active absente) est un défaut de capture QA (champs `xp: null` sur les combats), pas un signal de balance : aucune suggestion n'est émise.

## Protocole de décision

1. **`classification === 'no-signal'`** → corriger la capture QA des XP de combat ; ne toucher à aucun multiplicateur.
2. **`ratio_breached` avec XP active capturée** → le passif écrase la boucle active. Premier levier : `PASSIVE_XP_MULTIPLIER`, par pas de `0.05` sans descendre sous `0.2`.
3. **`classification === 'active-dominant'`** (ratio < 0,5) → la progression passive devient marginale. Réaugmenter `PASSIVE_XP_MULTIPLIER` par pas de `0.05` sans dépasser `0.4`.
4. **Synergie insuffisante** → ajuster `SYNERGY_PER_ACTIVE_FIGHT` ou `SYNERGY_FIGHTS_CAP`, jamais les deux à la fois, et vérifier que `CAP × PER_FIGHT >= SYNERGY_BONUS`.
5. **`MAX_PASSIVE_RATIO`** reste à `2` : c'est la garantie joueur issue de #1920. Ne le modifier qu'avec une décision explicite changement de design.

Après chaque ajustement : attendre les runs QA suivants (au moins 5 runs avec XP active capturée) avant un second levier. Un seul levier par issue et par fenêtre de mesure.

## Où intervenir

- Multiplicateurs et plafonds : `src/config/dualXPConfig.ts`.
- Formules et garde-fous numériques : `src/utils/dualXpUtils.ts`.
- Seuils de monitoring et suggestion : `scripts/analyze-qa-stats.ts` (`computeDualXpBalance`, `dualXpBalanceSuggestions`).
- Tests de non-régression : `src/test/unit/dualXp.test.ts`, `dualXpCalculators.test.ts`, `dualXpIntegration.test.ts`, `dualXpMonitoring.test.ts`.

Aucune migration de base de données n'est nécessaire : les gains restent calculés côté client et aucun nouveau champ n'est persisté. Si une courbe d'essence idle est modifiée ultérieurement, répercuter le changement dans `api/idle-processor` (`SELECT_COLUMNS` et `calculateIdleEssence`).
