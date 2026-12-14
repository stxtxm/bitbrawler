# Dual XP — équilibrage et monitoring

Système Dual XP : séparer l'XP **active** (combats PvP/PvE/boss en direct) de l'XP
**passive** (idle/offline), valoriser la boucle active sans couper la progression
passive, et mesurer le ratio en production.

Issue : #1929 (campagne #1920). Module : `src/utils/dualXpUtils.ts`,
configuration : `src/config/dualXpConfig.ts`.

## Problème mesuré

Signal QA du 2026-12-14 : **96.7 %** de l'XP observée vient du traitement
idle/offline (16 279 XP sur 30 runs). La boucle de combat active est marginale,
donc les actions du joueur ne se ressentent pas.

## Modèle

```
XP active  = base_combat * ACTIVE_XP_MULTIPLIER * multiplicateur_de_série
XP passive = base_idle  * PASSIVE_XP_MULTIPLIER * (1 + bonus_synergie)
             puis plafonnée à MAX_PASSIVE_RATIO * XP active du même relevé
```

| Constante | Valeur | Rôle |
|---|---|---|
| `ACTIVE_XP_MULTIPLIER` | 1.0 | Pas de nerf de l'XP active existante |
| `PASSIVE_XP_MULTIPLIER` | 0.3 | L'idle rapporte 30 % de sa base : la progression passive reste un complément |
| `MAX_PASSIVE_RATIO` | 2.0 | L'XP passive cumulée ne dépasse pas 2x l'XP active (plafond de la proposition #1920) |
| `STREAK_MULTIPLIER_PER_WIN` | 0.1 | +10 % d'XP active par victoire d'affilée |
| `STREAK_MULTIPLIER_CAP` | 1.5 | Série plafonnée à +50 % (5 victoires) |
| `SYNERGY_BONUS_PER_ACTIVE_WIN` | 0.02 | +2 % d'XP passive par victoire active |
| `SYNERGY_BONUS_MAX` | 0.2 | Synergie plafonnée à +20 % (10 victoires) |
| `MIN_BALANCE_RUNS` | 5 | Seuil avant qu'un signal de monitoring soit émis |

### Sémantique du plafond

- Le plafond s'applique au cumul de la fenêtre : `passive <= 2 * active`.
- Sans aucune XP active dans la fenêtre, le plafond est **zéro** : un joueur qui
  ne fait que de l'idle ne gagne pas d'XP passive. C'est la lecture littérale de
  la proposition #1920. Avant de câbler le système en production (#1926), décider
  explicitement d'un plancher éventuel si les données QA montrent une famine.
- À exactement `passive = 2 * active`, le relevé est **équilibré** (pas de
  dépassement).

### Classification d'un relevé

| Ratio passif/actif | Classe |
|---|---|
| aucun XP | `empty` |
| `< 0.5` | `active-dominant` |
| `0.5 – 2` | `balanced` |
| `> 2` | `passive-dominant` |

## Monitoring en production

`scripts/analyze-qa-stats.ts` expose un bloc `dual_xp` dans
`qa/analysis-latest.json` (et une ligne `Dual XP:` en console) :

```json
"dual_xp": {
  "runs_with_data": 30,
  "active_xp": 500,
  "passive_xp": 4500,
  "passive_share_pct": 90,
  "passive_to_active_ratio": 9,
  "ratio_breached": true,
  "classification": "passive-dominant"
}
```

- `active_xp` = XP des combats enregistrés (`xp_fights`).
- `passive_xp` = XP idle observée + XP non expliquée par le harnais
  (`xp_idle_observed + xp_unaccounted`) : les deux sont de la progression
  passive/hors combat.
- `passive_to_active_ratio` vaut `null` quand il n'y a aucune XP active
  (Infinity n'est pas sérialisable en JSON).
- Une suggestion n'est émise que si `runs_with_data >= MIN_BALANCE_RUNS` **et**
  `ratio_breached` (ratio > 2). Elle n'est jamais émise sur le cumul historique :
  seule la fenêtre récente est lue.

## Guidelines d'équilibrage futur

1. **Un seul levier par changement** : `PASSIVE_XP_MULTIPLIER`, puis
   `MAX_PASSIVE_RATIO`, puis les bonus de série/synergie. Jamais plusieurs dans
   la même issue.
2. **Re-mesurer avant de re-toucher** : attendre au moins `MIN_BALANCE_RUNS`
   nouveaux runs QA. Un signal à 1-2 runs n'est pas une preuve.
3. **Fenêtre récente uniquement** : ne jamais décider sur le cumul historique,
   qui mélange les ères d'équilibrage.
4. **Cible** : part passive ≤ 66.7 % (ratio ≤ 2). La zone saine est
   `0.5 <= ratio <= 2` ; en dessous de 0.5 l'idle devient négligeable.
5. **Miroir serveur** : toute modification des gains idle doit être répercutée
   dans `api/idle-processor` (client et serveur doivent calculer pareil).
6. **Ne pas casser l'actif** : `ACTIVE_XP_MULTIPLIER` reste ≥ 1 et le
   multiplicateur de série ne doit jamais dépasser `STREAK_MULTIPLIER_CAP`.
7. **Documenter chaque ajustement** dans l'issue/PR correspondante avec le
   relevé QA avant/après.

## Tests

```bash
npx vitest run src/test/unit/dualXpUtils.test.ts src/test/unit/dualXpIntegration.test.ts
npx vitest run src/test/unit/qa-analysis.test.ts -t "QA XP Accounting"
```

- `dualXpUtils.test.ts` : tous les calculateurs (série, synergie, actif, passif,
  plafond, classification).
- `dualXpIntegration.test.ts` : alimente les calculateurs avec les fonctions
  existantes `calculateFightXp` (combat) et `calculateIdleXp` (idle) et vérifie
  le plafond sur une session mixte.
- `qa-analysis.test.ts` : miroir du monitoring + vérification que le script
  expose `dual_xp`.

## Intégration en production

Ce module est **pur** (aucun effet de bord) et n'est pas encore câblé dans les
chemins de gain d'XP : l'intégration combat (#1925), idle (#1926), le modèle de
données (#1927) et l'UI (#1928) restent à faire dans leurs sous-issues
respectives. Une fois câblés, `resolveDualXpGain` remplace la combinaison
ad-hoc des multiplicateurs dans `GameContext`/`CombatView`/`useIdleCombat`.
