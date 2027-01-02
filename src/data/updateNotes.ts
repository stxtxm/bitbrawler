export type UpdateNote = {
  version: string;
  date: string;
  title: string;
  changes: string[];
  archived?: boolean;
};

export const UPDATE_NOTES: UpdateNote[] = [
  {
    version: '5.75.1',
    date: '2027-01-02',
    title: 'test(content): tier 41-50 — update item-assets and codex tests (PR #2174)',
    changes: [
      '✅ test(content): tier 41-50 — update item-assets and codex tests — livré automatiquement apres le merge de la PR #2174.',
    ],
  },
  {
    version: '5.75.0',
    date: '2027-01-02',
    title: 'feat(content): tier 41-50 — add 5 items to itemAssets (PR #2172)',
    changes: [
      '✅ feat(content): tier 41-50 — add 5 items to itemAssets — livré automatiquement apres le merge de la PR #2172.',
    ],
  },
  {
    version: '5.74.1',
    date: '2027-01-02',
    title: 'test(content): tier 41-50 — update monster-assets test suite (PR #2173)',
    changes: [
      '✅ test(content): tier 41-50 — update monster-assets test suite — livré automatiquement apres le merge de la PR #2173.',
    ],
  },
  {
    version: '5.74.0',
    date: '2027-01-02',
    title: 'feat(content): tier 41-50 — add 2 monsters (assets + visual scale) (PR #2170)',
    changes: [
      '✅ feat(content): tier 41-50 — add 2 monsters (assets + visual scale) — livré automatiquement apres le merge de la PR #2170.',
    ],
  },
  {
    version: '5.73.9',
    date: '2027-01-02',
    title: 'chore: Boost essence gains for QA-FRESH players - avg essence before shop only 14.83💎 (PR #2171)',
    changes: [
      '✅ chore: Boost essence gains for QA-FRESH players - avg essence before shop only 14.83💎 — livré automatiquement apres le merge de la PR #2171.',
    ],
  },
  {
    version: '5.73.8',
    date: '2027-01-02',
    title: 'chore: Fix negative essence net per run (-0.42 avg) (PR #2159)',
    changes: [
      '✅ chore: Fix negative essence net per run (-0.42 avg) — livré automatiquement apres le merge de la PR #2159.',
    ],
  },
  {
    version: '5.73.7',
    date: '2027-01-02',
    title: 'fix(ci): slug primaire retiré du catalogue et budgets tech-lead relevés (PR #2167)',
    changes: [
      '✅ fix(ci): slug primaire retiré du catalogue et budgets tech-lead relevés — livré automatiquement apres le merge de la PR #2167.',
    ],
  },
  {
    version: '5.73.6',
    date: '2026-12-31',
    title: 'test(ci): contrat retry exit 45 et commentaire budget reviewer (PR #2155)',
    changes: [
      '✅ test(ci): contrat retry exit 45 et commentaire budget reviewer — livré automatiquement apres le merge de la PR #2155.',
    ],
  },
  {
    version: '5.73.5',
    date: '2026-12-31',
    title: 'fix(ci): retenter une fois sur surcharge provider transitoire (tech-lead) (PR #2153)',
    changes: [
      '✅ fix(ci): retenter une fois sur surcharge provider transitoire (tech-lead) — livré automatiquement apres le merge de la PR #2153.',
    ],
  },
  {
    version: '5.73.4',
    date: '2026-12-30',
    title: 'chore: Fix essence net negative -1.14/run, balance idle economy (PR #2152)',
    changes: [
      '✅ chore: Fix essence net negative -1.14/run, balance idle economy — livré automatiquement apres le merge de la PR #2152.',
    ],
  },
  {
    version: '5.73.3',
    date: '2026-12-29',
    title: 'Proposition: Dynamic Shop System with Player Tiers (PR #2140)',
    changes: [
      '✅ Proposition: Dynamic Shop System with Player Tiers — livré automatiquement apres le merge de la PR #2140.',
    ],
  },
  {
    version: '5.73.2',
    date: '2026-12-29',
    title: 'test: dynamic shop - tier logic, adaptive offers and ShopPanel tests (PR #2143)',
    changes: [
      '✅ test: dynamic shop - tier logic, adaptive offers and ShopPanel tests — livré automatiquement apres le merge de la PR #2143.',
    ],
  },
  {
    version: '5.73.1',
    date: '2026-12-29',
    title: 'fix(boss): difficulté réduite vers 25-35% de victoires (#2132) (PR #2147)',
    changes: [
      '✅ fix(boss): difficulté réduite vers 25-35% de victoires (#2132) — livré automatiquement apres le merge de la PR #2147.',
    ],
  },
  {
    version: '5.73.0',
    date: '2026-12-29',
    title: 'feat: dynamic shop - dynamic pricing, bundles and starter pack (PR #2142)',
    changes: [
      '✅ feat: dynamic shop - dynamic pricing, bundles and starter pack — livré automatiquement apres le merge de la PR #2142.',
    ],
  },
  {
    version: '5.72.0',
    date: '2026-12-28',
    title: 'feat: Update idle-processor server constants for essence economy (PR #2127)',
    changes: [
      '✅ feat: Update idle-processor server constants for essence economy — livré automatiquement apres le merge de la PR #2127.',
    ],
  },
  {
    version: '5.71.0',
    date: '2026-12-27',
    title: 'feat(arena): quête de retour en chip compacte (PR #2117)',
    changes: [
      '✅ feat(arena): quête de retour en chip compacte — livré automatiquement apres le merge de la PR #2117.',
    ],
  },
  {
    version: '5.70.2',
    date: '2026-12-27',
    title: 'fix(arena): quête de retour retirée de l\'UI, PvP resserré (PR #2116)',
    changes: [
      '✅ fix(arena): quête de retour retirée de l\'UI, PvP resserré — livré automatiquement apres le merge de la PR #2116.',
    ],
  },
  {
    version: '5.70.1',
    date: '2026-12-27',
    title: 'fix(arena): header compacté, PvE/PvP entièrement visibles sur Pixel 9a (PR #2115)',
    changes: [
      '✅ fix(arena): header compacté, PvE/PvP entièrement visibles sur Pixel 9a — livré automatiquement apres le merge de la PR #2115.',
    ],
  },
  {
    version: '5.70.0',
    date: '2026-12-27',
    title: 'feat(tech-lead): injecter le rapport télémétrie D1/D7 (#1260) (PR #2114)',
    changes: [
      '✅ feat(tech-lead): injecter le rapport télémétrie D1/D7 (#1260) — livré automatiquement apres le merge de la PR #2114.',
    ],
  },
  {
    version: '5.69.4',
    date: '2026-12-27',
    title: 'fix(boss): les dégâts persistent entre tentatives — win rate relevé (#2107) (PR #2113)',
    changes: [
      '✅ fix(boss): les dégâts persistent entre tentatives — win rate relevé (#2107) — livré automatiquement apres le merge de la PR #2113.',
    ],
  },
  {
    version: '5.69.3',
    date: '2026-12-26',
    title: 'fix(arena): quête de retour réservée au PvE, panneau compacté (PR #2103)',
    changes: [
      '✅ fix(arena): quête de retour réservée au PvE, panneau compacté — livré automatiquement apres le merge de la PR #2103.',
    ],
  },
  {
    version: '5.69.2',
    date: '2026-12-26',
    title: 'test(active-xp): couverture de l\'écran victoire milestones (PR #2102)',
    changes: [
      '✅ test(active-xp): couverture de l\'écran victoire milestones — livré automatiquement apres le merge de la PR #2102.',
    ],
  },
  {
    version: '5.69.1',
    date: '2026-12-26',
    title: 'fix: Adjust essence gains to prevent net loss per run (avg -3.13/run) (PR #2082)',
    changes: [
      '✅ fix: Adjust essence gains to prevent net loss per run (avg -3.13/run) — livré automatiquement apres le merge de la PR #2082.',
    ],
  },
  {
    version: '5.69.0',
    date: '2026-12-25',
    title: 'feat(active-xp): persistance active_xp + comptabilisation des gains actifs (PR #2084)',
    changes: [
      '✅ feat(active-xp): persistance active_xp + comptabilisation des gains actifs — livré automatiquement apres le merge de la PR #2084.',
    ],
  },
  {
    version: '5.68.0',
    date: '2026-12-25',
    title: 'feat: Active XP System - Implement synergy bonus system (PR #2064)',
    changes: [
      '✅ feat: Active XP System - Implement synergy bonus system — livré automatiquement apres le merge de la PR #2064.',
    ],
  },
  {
    version: '5.67.0',
    date: '2026-12-25',
    title: 'feat: Active XP System - Configure milestone thresholds and rewards (PR #2074)',
    changes: [
      '✅ feat: Active XP System - Configure milestone thresholds and rewards — livré automatiquement apres le merge de la PR #2074.',
    ],
  },
  {
    version: '5.66.0',
    date: '2026-12-25',
    title: 'feat: Dual XP System - Character data model updates (PR #2010)',
    changes: [
      '✅ feat: Dual XP System - Character data model updates — livré automatiquement apres le merge de la PR #2010.',
    ],
  },
  {
    version: '5.65.1',
    date: '2026-12-25',
    title: 'docs(patch-notes): entrée Combat Coach v5.50.0 (supersède #1983) (PR #2083)',
    changes: [
      '✅ docs(patch-notes): entrée Combat Coach v5.50.0 (supersède #1983) — livré automatiquement apres le merge de la PR #2083.',
    ],
  },
  {
    version: '5.65.0',
    date: '2026-12-25',
    title: 'feat: Add 2 monsters + 5 items for tier 25-30 (underrepresented level range) (PR #2070)',
    changes: [
      '✅ feat: Add 2 monsters + 5 items for tier 25-30 (underrepresented level range) — livré automatiquement apres le merge de la PR #2070.',
    ],
  },
  {
    version: '5.64.1',
    date: '2026-12-25',
    title: 'Proposition: Return Rites — transformer le rituel de retour offline en choix (1 rite parmi 3) (PR #2029)',
    changes: [
      '✅ Proposition: Return Rites — transformer le rituel de retour offline en choix (1 rite parmi 3) — livré automatiquement apres le merge de la PR #2029.',
    ],
  },
  {
    version: '5.64.0',
    date: '2026-12-25',
    title: 'feat: Biome Rush — miroir serveur dans idle-processor (PR #1882)',
    changes: [
      '✅ feat: Biome Rush — miroir serveur dans idle-processor — livré automatiquement apres le merge de la PR #1882.',
    ],
  },
  {
    version: '5.63.0',
    date: '2026-12-25',
    title: 'feat: Biome Rush — appliquer le bonus aux gains idle côté client (PR #1890)',
    changes: [
      '✅ feat: Biome Rush — appliquer le bonus aux gains idle côté client — livré automatiquement apres le merge de la PR #1890.',
    ],
  },
  {
    version: '5.62.1',
    date: '2026-12-25',
    title: 'Proposition: Titan Ledger — progression permanente par boss qui capitalise les défaites (PR #1900)',
    changes: [
      '✅ Proposition: Titan Ledger — progression permanente par boss qui capitalise les défaites — livré automatiquement apres le merge de la PR #1900.',
    ],
  },
  {
    version: '5.62.0',
    date: '2026-12-25',
    title: 'feat: Titan Ledger — jauge ATTUNEMENT dans BossScreen (props-only) (PR #1905)',
    changes: [
      '✅ feat: Titan Ledger — jauge ATTUNEMENT dans BossScreen (props-only) — livré automatiquement apres le merge de la PR #1905.',
    ],
  },
  {
    version: '5.61.0',
    date: '2026-12-25',
    title: 'feat: Titan Ledger — utilitaire pur des paliers d\'attunement (+ tests de bornes) (PR #1903)',
    changes: [
      '✅ feat: Titan Ledger — utilitaire pur des paliers d\'attunement (+ tests de bornes) — livré automatiquement apres le merge de la PR #1903.',
    ],
  },
  {
    version: '5.60.0',
    date: '2026-12-25',
    title: 'feat: Active XP System - Create SQL migration for active_xp column (PR #2066)',
    changes: [
      '✅ feat: Active XP System - Create SQL migration for active_xp column — livré automatiquement apres le merge de la PR #2066.',
    ],
  },
  {
    version: '5.59.2',
    date: '2026-12-25',
    title: 'fix: Resolve shop divergence between QA cohorts - QA-FRESH at 17% vs 50-55% (PR #2071)',
    changes: [
      '✅ fix: Resolve shop divergence between QA cohorts - QA-FRESH at 17% vs 50-55% — livré automatiquement apres le merge de la PR #2071.',
    ],
  },
  {
    version: '5.59.1',
    date: '2026-12-25',
    title: 'fix: Reduce boss HP multiplier 2.1 → 1.8 (boost boss win rate) (PR #2069)',
    changes: [
      '✅ fix: Reduce boss HP multiplier 2.1 → 1.8 (boost boss win rate) — livré automatiquement apres le merge de la PR #2069.',
    ],
  },
  {
    version: '5.59.0',
    date: '2026-12-24',
    title: 'feat(arena): infos idle dans le header PvE, suppression des conseils tactiques PvP (PR #2077)',
    changes: [
      '✅ feat(arena): infos idle dans le header PvE, suppression des conseils tactiques PvP — livré automatiquement apres le merge de la PR #2077.',
    ],
  },
  {
    version: '5.58.5',
    date: '2026-12-24',
    title: 'fix(hof): bouton REVANCHE géant qui cassait la carte rival (mobile) (PR #2076)',
    changes: [
      '✅ fix(hof): bouton REVANCHE géant qui cassait la carte rival (mobile) — livré automatiquement apres le merge de la PR #2076.',
    ],
  },
  {
    version: '5.58.4',
    date: '2026-12-17',
    title: 'fix(inventory): layout mobile réparé (scroll unique, boutons d\'action atteignables) (PR #2013)',
    changes: [
      '✅ fix(inventory): layout mobile réparé (scroll unique, boutons d\'action atteignables) — livré automatiquement apres le merge de la PR #2013.',
    ],
  },
  {
    version: '5.58.3',
    date: '2026-12-17',
    title: 'docs(db): migration des colonnes manquantes de characters (ascension_level, monster_kills, monster_encounters, abyssal_boss_progress) (PR #2012)',
    changes: [
      '✅ docs(db): migration des colonnes manquantes de characters (ascension_level, monster_kills, monster_encounters, abyssal_boss_progress) — livré automatiquement apres le merge de la PR #2012.',
    ],
  },
  {
    version: '5.58.2',
    date: '2026-12-17',
    title: 'fix: écritures characters résilientes à une colonne optionnelle absente (PGRST204 ascension_level) (PR #1967)',
    changes: [
      '✅ fix: écritures characters résilientes à une colonne optionnelle absente (PGRST204 ascension_level) — livré automatiquement apres le merge de la PR #1967.',
    ],
  },
  {
    version: '5.58.1',
    date: '2026-12-17',
    title: 'fix(idle): le sweep cron traite les last_idle_check les plus anciens en premier (faim des lignes profondes) (PR #2011)',
    changes: [
      '✅ fix(idle): le sweep cron traite les last_idle_check les plus anciens en premier (faim des lignes profondes) — livré automatiquement apres le merge de la PR #2011.',
    ],
  },
  {
    version: '5.58.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - UI integration displaying active/passive XP (PR #2001)',
    changes: [
      '✅ feat: Dual XP System - UI integration displaying active/passive XP — livré automatiquement apres le merge de la PR #2001.',
    ],
  },
  {
    version: '5.57.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - Combat system integration (PR #2000)',
    changes: [
      '✅ feat: Dual XP System - Combat system integration — livré automatiquement apres le merge de la PR #2000.',
    ],
  },
  {
    version: '5.56.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - useDualXP hook for UI integration (PR #1999)',
    changes: [
      '✅ feat: Dual XP System - useDualXP hook for UI integration — livré automatiquement apres le merge de la PR #1999.',
    ],
  },
  {
    version: '5.55.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - Synergies calculation (combo, streak, elemental) (PR #1996)',
    changes: [
      '✅ feat: Dual XP System - Synergies calculation (combo, streak, elemental) — livré automatiquement apres le merge de la PR #1996.',
    ],
  },
  {
    version: '5.54.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - Passive (idle/offline) XP calculation engine (PR #1997)',
    changes: [
      '✅ feat: Dual XP System - Passive (idle/offline) XP calculation engine — livré automatiquement apres le merge de la PR #1997.',
    ],
  },
  {
    version: '5.53.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - Active XP calculation engine (PR #1998)',
    changes: [
      '✅ feat: Dual XP System - Active XP calculation engine — livré automatiquement apres le merge de la PR #1998.',
    ],
  },
  {
    version: '5.52.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - Core system types and interfaces (PR #2003)',
    changes: [
      '✅ feat: Dual XP System - Core system types and interfaces — livré automatiquement apres le merge de la PR #2003.',
    ],
  },
  {
    version: '5.51.0',
    date: '2026-12-17',
    title: 'feat: Dual XP System - Configuration constants (PR #2002)',
    changes: [
      '✅ feat: Dual XP System - Configuration constants — livré automatiquement apres le merge de la PR #2002.',
    ],
  },
  {
    version: '5.50.0',
    date: '2026-12-16',
    title: 'Combat Coach — post-defeat build diagnosis and recommendations (campagne #1916)',
    changes: [
      'After a loss, a compact Combat Coach card ranks up to 3 tips explaining what held you back: a weak stat spread, an empty equipment slot, or an elemental disadvantage.',
      'Each tip has an Apply button that jumps straight to stat allocation or your inventory, so you can fix the build in one tap.',
      'The coach can be turned on or off in Settings, and it never changes combat results, rewards or matchmaking.',
    ],
  },
  {
    version: '5.50.0',
    date: '2026-12-16',
    title: 'feat: intégration unique du Dual XP (sessions actif/passif, UI, miroir offline) (PR #1984)',
    changes: [
      '✅ feat: intégration unique du Dual XP (sessions actif/passif, UI, miroir offline) — livré automatiquement apres le merge de la PR #1984.',
    ],
  },
  {
    version: '5.49.0',
    date: '2026-12-16',
    title: 'feat: Guide de Combat — carte props-only CombatCoachCard + SCSS (PR #1961)',
    changes: [
      '✅ feat: Guide de Combat — carte props-only CombatCoachCard + SCSS — livré automatiquement apres le merge de la PR #1961.',
    ],
  },
  {
    version: '5.48.2',
    date: '2026-12-16',
    title: 'fix: High-level player progression wall - 0% win rates at levels 43, 59, 62, 67, 74, 79, 91 (PR #1936)',
    changes: [
      '✅ fix: High-level player progression wall - 0% win rates at levels 43, 59, 62, 67, 74, 79, 91 — livré automatiquement apres le merge de la PR #1936.',
    ],
  },
  {
    version: '5.48.1',
    date: '2026-12-16',
    title: 'chore: Boost essence BASE_RATE to fix negative net essence per run (PR #1886)',
    changes: [
      '✅ chore: Boost essence BASE_RATE to fix negative net essence per run — livré automatiquement apres le merge de la PR #1886.',
    ],
  },
  {
    version: '5.48.0',
    date: '2026-12-16',
    title: 'feat(content): 5 items niveau 73-77 (tier vide de 5 niveaux) à synergie élémentaire (PR #1975)',
    changes: [
      '✅ feat(content): 5 items niveau 73-77 (tier vide de 5 niveaux) à synergie élémentaire — livré automatiquement apres le merge de la PR #1975.',
    ],
  },
  {
    version: '5.47.0',
    date: '2026-12-16',
    title: 'feat(content): 5 items niveau 21-24 à synergie élémentaire (PR #1877)',
    changes: [
      '✅ feat(content): 5 items niveau 21-24 à synergie élémentaire — livré automatiquement apres le merge de la PR #1877.',
    ],
  },
  {
    version: '5.46.1',
    date: '2026-12-09',
    title: 'Proposition: Shop Demand Curve — rendre le signal prix mesurable avant le 6e cycle de hausse à l\'aveugle (QA harness, zéro changement joueur) (PR #1849)',
    changes: [
      '✅ Proposition: Shop Demand Curve — rendre le signal prix mesurable avant le 6e cycle de hausse à l\'aveugle (QA harness, zéro changement joueur) — livré automatiquement apres le merge de la PR #1849.',
    ],
  },
  {
    version: '5.46.0',
    date: '2026-12-09',
    title: 'feat: Réduire le idle win rate de 77% à ~65% pour équilibrer le mode idle (PR #1851)',
    changes: [
      '✅ feat: Réduire le idle win rate de 77% à ~65% pour équilibrer le mode idle — livré automatiquement apres le merge de la PR #1851.',
    ],
  },
  {
    version: '5.45.1',
    date: '2026-12-08',
    title: 'Proposition: Combat Juice Pass — hit-stop, screen-shake, haptics et audio de combat (feel du travail, pas balance) (PR #1809)',
    changes: [
      '✅ Proposition: Combat Juice Pass — hit-stop, screen-shake, haptics et audio de combat (feel du travail, pas balance) — livré automatiquement apres le merge de la PR #1809.',
    ],
  },
  {
    version: '5.45.0',
    date: '2026-12-08',
    title: 'feat: Pixel Season Pass — compteurs salvage, idle claim et streak (PR #1838)',
    changes: [
      '✅ feat: Pixel Season Pass — compteurs salvage, idle claim et streak — livré automatiquement apres le merge de la PR #1838.',
    ],
  },
  {
    version: '5.44.0',
    date: '2026-12-08',
    title: 'feat: Pixel Season Pass — hub UI PassTrack (tracks gratuit/premium cosmétique) (PR #1836)',
    changes: [
      '✅ feat: Pixel Season Pass — hub UI PassTrack (tracks gratuit/premium cosmétique) — livré automatiquement apres le merge de la PR #1836.',
    ],
  },
  {
    version: '5.43.0',
    date: '2026-12-08',
    title: 'feat: Combat Juice — calibrer hit-stop et shake KO dans CombatView (PR #1820)',
    changes: [
      '✅ feat: Combat Juice — calibrer hit-stop et shake KO dans CombatView — livré automatiquement apres le merge de la PR #1820.',
    ],
  },
  {
    version: '5.42.0',
    date: '2026-12-08',
    title: 'feat: Combat Juice — socle presets light/heavy/crit + hit-stop centralisé (PR #1814)',
    changes: [
      '✅ feat: Combat Juice — socle presets light/heavy/crit + hit-stop centralisé — livré automatiquement apres le merge de la PR #1814.',
    ],
  },
  {
    version: '5.41.1',
    date: '2026-12-08',
    title: 'docs: patch notes 5.41.0 consolidées (QA Data Contract, Idle Cap Ping, Hall of Fame Rivalries) (PR #1842)',
    changes: [
      '✅ docs: patch notes 5.41.0 consolidées (QA Data Contract, Idle Cap Ping, Hall of Fame Rivalries) — livré automatiquement apres le merge de la PR #1842.',
    ],
  },
  {
    version: '5.41.0',
    date: '2026-12-08',
    title: 'Sprint 5.41.0 — QA Data Contract, Idle Cap Ping et Hall of Fame Rivalries',
    changes: [
      'QA Data Contract: fiabilisation des statistiques — les erreurs récurrentes qui faussaient 43.6% des runs QA sont éliminées.',
      'Chaque métrique QA affiche désormais sa fiabilité (ex: "3 semaines sans signal boss fiable") et aucune décision de balance n\'est prise sur une métrique "confidence: low".',
      'Runbook des erreurs récurrentes documenté automatiquement avec solutions préventives — base QA saine pour les décisions shop, idle, PvE et streak.',
      'Idle Cap Ping: la progression idle hors-ligne plafonne à 8h, avec un rappel push quotidien opt-in quand le cap est atteint ou que la lootbox journalière est prête.',
      'Écran "While You Were Away" récapitulant combats, XP, essence et niveaux gagnés hors-ligne, avec claim en un tap au lancement suivant.',
      'Coffre de retour échelonné selon l\'absence: éligible à 2h, uncommon garanti à 8h, rare à 24h, epic ou double roll à 72h — un claim par absence.',
      'Aucune décroissance, aucune perte de progression et aucun changement de balance: le bonus de retour ajoute seulement des récompenses, jamais de pay-to-win.',
      'Hall of Fame Rivalries: un rival fantôme persistant du même niveau suit le joueur entre les sessions, avec un record head-to-head sauvegardé localement (aucune migration DB).',
      'Bannière "RIVAL: nom (3-2 contre toi)" dans l\'Arène avec revanche en un tap via le matchmaking PvP existant, et carte YOUR RIVAL dans le Hall of Fame.',
      'Le rival est renouvelé s\'il s\'écarte de plus de 3 niveaux ou devient obsolète après 7 jours; un rappel push opt-in (max 1/jour) signale qu\'il prend l\'avantage.',
      'Matchmaking même niveau et balance de combat inchangés: le rival est un visage familier, jamais un raccourci pay-to-win.',
    ],
  },
  {
    version: '5.40.0',
    date: '2026-12-07',
    title: 'feat: Daily Contracts — brancher tracking PvE, essence et toast dans GameContext (PR #1792)',
    changes: [
      '✅ feat: Daily Contracts — brancher tracking PvE, essence et toast dans GameContext — livré automatiquement apres le merge de la PR #1792.',
    ],
  },
  {
    version: '5.39.5',
    date: '2026-12-07',
    title: 'docs: 5.39.4 patch notes for campaign #1163 (PR #1796)',
    changes: [
      '✅ docs: 5.39.4 patch notes for campaign #1163 — livré automatiquement apres le merge de la PR #1796.',
    ],
  },
  {
    version: '5.39.4',
    date: '2026-12-07',
    title: 'Build Presets — 3 stances sauvegardées pour expérimenter sans effort au mur lvl 30+',
    changes: [
      'Build Presets: 3 stances sauvegardées par personnage (PvP/Boss/Farm) avec capture/apply en 1-tap hors combat.',
      'Affichage de l\'affinité dominante par stance et snapshot des 3 slots (arme/armure/accessoire) dans l\'InventoryPanel.',
      'Swap interdit en combat et pendant les boss pools pour éviter les exploits, presets conservés après Pixel Rebirth.',
      'Code défensif avec champ optionnel build_presets?, optional chaining et fallback stance courante.',
      'Synergies avec Pre-Fight Intel (#1124), Defeat Debrief (#1161) et compendium pour tracker les performances par stance.',
    ],
  },
  {
    version: '5.39.3',
    date: '2026-12-07',
    title: 'docs: aligner les notes Field Ops sur le comportement réel (essence, niveau RAID BOSS, sélecteur) (PR #1781)',
    changes: [
      '✅ docs: aligner les notes Field Ops sur le comportement réel (essence, niveau RAID BOSS, sélecteur) — livré automatiquement apres le merge de la PR #1781.',
    ],
  },
  {
    version: '5.39.2',
    date: '2026-12-07',
    title: 'docs: v5.39.1 patch notes for campaign #1315 (PR #1780)',
    changes: [
      '✅ docs: v5.39.1 patch notes for campaign #1315 — livré automatiquement apres le merge de la PR #1780.',
    ],
  },
  {
    version: '5.39.1',
    date: '2026-12-07',
    title: 'Junkyard Ascension — complete implementation with terminal rewards and QA tracking',
    changes: [
      'Junkyard Ascension — fully implemented with difficulty tiers 1-10, UI controls in ActionPanel (level 30+), and complete PVE stat multiplier system (15% per tier).',
      'Added ascensionLevel column to characters table (SMALLINT, default 0) with proper migration script for human execution in Supabase Dashboard.',
      'Terminal rewards system: tiered Junkyard titles (Duelist → Ascendant), hue-tinted character badges, and +2% PvE essence per tier (capped at +20% with golden MAX badge at tier 10).',
      'Complete QA integration: ascension level exposed in stats.json and telemetry events, tracking player adoption and tier progression without affecting balance.',
      'PvP completely untouched — no competitive advantages, difficulty purely opt-in, and nothing resets: Ascension stacks with existing progress.',
    ],
  },
  {
    version: '5.39.0',
    date: '2026-12-07',
    title: 'Pixel Boutique — cosmetic shop, opt-in rewarded bonuses, zero pay-to-win',
    changes: [
      'Pixel Boutique: a new cosmetic tab in your inventory with fixed prices — buy the exact avatar palette, particle trail or name frame you want, no paid gacha.',
      'Everything sold is cosmetic only: zero impact on combat stats, and the free daily lootbox is untouched ("sell agency, gacha comes free").',
      'Opt-in rewarded bonuses, capped at 3 per day: double your offline claim, get one extra PvP fight when you are out, or reroll an 8-Bit Emporium offer.',
      'Your cosmetics can be equipped: avatar palette, name frame and particle trail render in the arena and the idle scene.',
      'Zero pay-to-win by construction: cosmetics are stored on your device (no database change), free players keep the exact same prestige maths, and no forced ad ever interrupts a fight.',
    ],
  },
  {
    version: '5.38.4',
    date: '2026-12-07',
    title: 'docs: v5.37.0 patch notes for campaign #1150 (PR #1773)',
    changes: [
      '✅ docs: v5.37.0 patch notes for campaign #1150 — livré automatiquement apres le merge de la PR #1773.',
    ],
  },
  {
    version: '5.38.3',
    date: '2026-12-07',
    title: 'docs: v5.36.0 patch notes for campaign #1307 (PR #1752)',
    changes: [
      '✅ docs: v5.36.0 patch notes for campaign #1307 — livré automatiquement apres le merge de la PR #1752.',
    ],
  },
  {
    version: '5.38.2',
    date: '2026-12-07',
    title: 'perf: batch idle cron writes and cut Supabase log volume (PR #1776)',
    changes: [
      '✅ perf: batch idle cron writes and cut Supabase log volume — livré automatiquement apres le merge de la PR #1776.',
    ],
  },
  {
    version: '5.38.1',
    date: '2026-12-07',
    title: 'docs: v5.36.0 patch notes for campaign #1456 (PR #1735)',
    changes: [
      '✅ docs: v5.36.0 patch notes for campaign #1456 — livré automatiquement apres le merge de la PR #1735.',
    ],
  },
  {
    version: '5.38.0',
    date: '2026-12-07',
    title: 'Golden Wisp & Ascension terminal',
    changes: [
      '✅ feat: Add ascension terminal badge and QA stats exposure — livré automatiquement apres le merge de la PR #1763.',
      'Golden Wisp — a glowing pixel sprite now randomly darts across combat scenes (PvP, boss fights, idle PvE) ~12% of the time; tap/click it for instant essence (+2) and a satisfying particle effect.',
      'Smart pity system — guaranteed wisp appearance after 20 fights without one, so attention is always rewarded eventually with no endless dry streaks.',
      'Daily cap protection — max 5 wisp rewards per day (Paris timezone, +10 essence max), stored locally to prevent economy inflation; missing a wisp costs nothing and all combat progression remains unchanged.',
      'Mobile-optimized — single-tap interaction with visual feedback, designed for quick attention without interrupting the flow of auto-battler combat.',
      'Cross-mode support — works in all combat scenarios: PvP arena, boss raids, and idle PvE monster encounters with appropriate scaling per mode.',
    ],
  },
  {
    version: '5.37.0',
    date: '2026-12-07',
    title: 'Golden Wisp — a surprise reward for paying attention during fights',
    changes: [
      'Golden Wisp — a glowing pixel wisp now darts across PvP, boss and idle PvE fights about 12% of the time; tap it for a small instant essence bonus (+2).',
      'Pity guarantee — if no wisp has appeared for 20 fights, the next one is certain, so a dry streak never lasts forever.',
      'Fair and capped — at most 5 wisp rewards per day (Paris reset, max +10 essence), stored on your device with no account changes; missing a wisp costs nothing and all combat stats, XP and loot rates stay the same.',
    ],
  },
  {
    version: '5.36.0',
    date: '2026-12-06',
    title: 'Breathing Wall, Eclipse Gateway & Codex Field Ops',
    changes: [
      'Breathing Wall — PvP matchmaking now follows a wave instead of a straight ramp: three levels of the usual opponent selection, one gentler level where a weaker nearby opponent is chosen, then the climb starts again from a higher point.',
      'Breather levels are deterministic and seeded by your level, so there is no rerolling for an easy fight; the dip is capped and the average difficulty keeps rising, keeping wins meaningful.',
      'Pure pacing — XP, essence, lootbox rates, opponent level range and all combat stats are untouched. No extra tap, no new screen, no pay-to-win.',
      'Eclipse Gateway — a new endgame boss, the Eclipse Warden, awaits at level 60 after the Frostpeak Monarch. Five attacks a day, the usual defeat pity, and 120 essence + 7x XP for the kill.',
      'Defeat the Warden once to unlock Eclipse, the fifth biome: its own terrain and monster pool, and the best idle reward multiplier in the game (1.7x).',
      'Codex Field Ops — hunt monsters in active PvE, track codex milestones, and unlock bestiary entries; victories pay the standard essence faucet.',
      'FIELD OPS is the active PvE hunt for levels 5-29, while RAID BOSS unlocks at level 20 in its dedicated tab.',
    ],
  },
  {
    version: '5.35.0',
    date: '2026-12-06',
    title: 'Return Ritual, Boss Phasing, Defeat Debrief & Combat Essence',
    changes: [
      'Return Ritual — after 1h+ away, a full-screen "Pendant ton absence" recap celebrates offline fights, XP, essence and levels (capped at 8h) with animated counters, pixel confetti and a one-tap claim.',
      'Boss Phasing — the raid boss HP bar is split into 3 segments; at ~67% and ~33% the boss enters PHASE 2 / PHASE 3 with flash, sprite bump and banner tells, slower but heavier hits, and one regeneration burst. Total HP and rewards unchanged.',
      'Defeat Debrief — after a loss (PvP, PvE or boss), one line explains the dominant cause (missed attacks, damage outpacing defense, boss HP remaining) with one actionable tip (DEX/FOCUS, VIT/armor, level or equipment). Read-only, no extra tap.',
      'Combat Essence Faucet — PvP and PvE victories now pay essence (1 + 0.35/level, max 20 per win) and idle victories pay 0.5 → 1.5, so combat funds the Shop and Forge alongside salvage.',
    ],
  },
  {
    version: '5.34.1',
    date: '2026-12-05',
    title: 'docs: v5.24.0 patch notes for campaign #1124 (PR #1672)',
    changes: [
      '✅ docs: v5.24.0 patch notes for campaign #1124 — livré automatiquement apres le merge de la PR #1672.',
    ],
  },
  {
    version: '5.34.0',
    date: '2026-12-04',
    title: 'Tactical Intel — read your opponent before the fight',
    changes: [
      'New pre-fight Intel card in PvP: see your opponent\'s archetype (Brute, Fast, Crit, Tank…) and a quick tip before you commit.',
      'One-tap “Suggested counter” highlights the best counter item you already own (from your inventory) — no forced equip, no penalty for ignoring it.',
      'PvP fights stay fully auto and fast; Intel is a read-only prep tool with zero balance changes.',
    ],
  },
  {
    version: '5.33.0',
    date: '2026-12-05',
    title: 'feat: arena midday refill - ActionPanel/UI consumption (PR #1648)',
    changes: [
      '✅ feat: arena midday refill - ActionPanel/UI consumption — livré automatiquement apres le merge de la PR #1648.',
    ],
  },
  {
    version: '5.32.0',
    date: '2026-12-05',
    title: 'feat: arena midday refill - GameContext bonus reservation/refund (PR #1653)',
    changes: [
      '✅ feat: arena midday refill - GameContext bonus reservation/refund — livré automatiquement apres le merge de la PR #1653.',
    ],
  },
  {
    version: '5.31.0',
    date: '2026-12-05',
    title: 'feat: Comeback Visibility — instrumentation QA (run record + bloc comeback_analysis) (PR #1641)',
    changes: [
      '✅ feat: Comeback Visibility — instrumentation QA (run record + bloc comeback_analysis) — livré automatiquement apres le merge de la PR #1641.',
    ],
  },
  {
    version: '5.30.0',
    date: '2026-12-05',
    title: 'feat: Eclipse Gateway — sélecteur du sentinelle dans l\'arène (boss-screen) (PR #1627)',
    changes: [
      '✅ feat: Eclipse Gateway — sélecteur du sentinelle dans l\'arène (boss-screen) — livré automatiquement apres le merge de la PR #1627.',
    ],
  },
  {
    version: '5.29.5',
    date: '2026-12-05',
    title: 'chore: Eclipse Gateway — mesure QA eclipse_unlocked_runs et fraîcheur sentinelle (PR #1639)',
    changes: [
      '✅ chore: Eclipse Gateway — mesure QA eclipse_unlocked_runs et fraîcheur sentinelle — livré automatiquement apres le merge de la PR #1639.',
    ],
  },
  {
    version: '5.29.4',
    date: '2026-12-05',
    title: 'fix(ci): implémenter les contrats workflow manquants (empty PR + PR_TITLE) (PR #1693)',
    changes: [
      '✅ fix(ci): implémenter les contrats workflow manquants (empty PR + PR_TITLE) — livré automatiquement apres le merge de la PR #1693.',
    ],
  },
  {
    version: '5.29.3',
    date: '2026-12-05',
    title: 'Migration: add col (PR #1638)',
    changes: [
      '✅ Migration: add col — livré automatiquement apres le merge de la PR #1638.',
    ],
  },
  {
    version: '5.29.2',
    date: '2026-12-05',
    title: 'Migration: add col (PR #1691)',
    changes: [
      '✅ Migration: add col — livré automatiquement apres le merge de la PR #1691.',
    ],
  },
  {
    version: '5.29.1',
    date: '2026-12-05',
    title: 'Migration: add col (PR #1688)',
    changes: [
      '✅ Migration: add col — livré automatiquement apres le merge de la PR #1688.',
    ],
  },
  {
    version: '5.29.0',
    date: '2026-12-05',
    title: 'feat: Pixel Companion — hook feed et câblage UI (Phase 2) (PR #1661)',
    changes: [
      '✅ feat: Pixel Companion — hook feed et câblage UI (Phase 2) — livré automatiquement apres le merge de la PR #1661.',
    ],
  },
  {
    version: '5.28.0',
    date: '2026-12-05',
    title: 'feat: Pixel Companion — montage du panneau dans les SETTINGS (PR #1651)',
    changes: [
      '✅ feat: Pixel Companion — montage du panneau dans les SETTINGS — livré automatiquement apres le merge de la PR #1651.',
    ],
  },
  {
    version: '5.27.0',
    date: '2026-12-05',
    title: 'feat: Pixel Companion — XP idle client, merge local/serveur et bonus XP post-calcul (PR #1660)',
    changes: [
      '✅ feat: Pixel Companion — XP idle client, merge local/serveur et bonus XP post-calcul — livré automatiquement apres le merge de la PR #1660.',
    ],
  },
  {
    version: '5.26.0',
    date: '2026-12-05',
    title: 'feat: Idle Cap Ping - Add push_subscriptions table schema (PR #1649)',
    changes: [
      '✅ feat: Idle Cap Ping - Add push_subscriptions table schema — livré automatiquement apres le merge de la PR #1649.',
    ],
  },
  {
    version: '5.25.0',
    date: '2026-12-05',
    title: 'feat: Pixel Companion — mapping Supabase tolérant + XP idle serveur (PR #1656)',
    changes: [
      '✅ feat: Pixel Companion — mapping Supabase tolérant + XP idle serveur — livré automatiquement apres le merge de la PR #1656.',
    ],
  },
  {
    version: '5.24.0',
    date: '2026-12-05',
    title: 'feat: Pixel Companion — progression XP, passifs et journal (utils purs) (PR #1658)',
    changes: [
      '✅ feat: Pixel Companion — progression XP, passifs et journal (utils purs) — livré automatiquement apres le merge de la PR #1658.',
    ],
  },
  {
    version: '5.23.0',
    date: '2026-12-04',
    title: 'feat: Pixel Boutique — garde-fou rewarded ads (opt-in, cap 3/jour) (PR #1662)',
    changes: [
      '✅ feat: Pixel Boutique — garde-fou rewarded ads (opt-in, cap 3/jour) — livré automatiquement apres le merge de la PR #1662.',
    ],
  },
  {
    version: '5.22.17',
    date: '2026-12-04',
    title: 'Proposition: Pixel Rebirth — prestige reset qui convertit le mur lvl 30+ en nouveau départ accéléré (2e pendule long-terme) (PR #1624)',
    changes: [
      '✅ Proposition: Pixel Rebirth — prestige reset qui convertit le mur lvl 30+ en nouveau départ accéléré (2e pendule long-terme) — livré automatiquement apres le merge de la PR #1624.',
    ],
  },
  {
    version: '5.22.16',
    date: '2026-12-04',
    title: 'Proposition: Weekend Surge — événement hebdo qui réutilise la boucle arène (pendule core/event) (PR #1623)',
    changes: [
      '✅ Proposition: Weekend Surge — événement hebdo qui réutilise la boucle arène (pendule core/event) — livré automatiquement apres le merge de la PR #1623.',
    ],
  },
  {
    version: '5.22.15',
    date: '2026-12-04',
    title: 'Proposition: Daily Contracts — 3 quêtes quotidiennes cross-systèmes qui donnent une raison d’ouvrir aujourd’hui (sans punir l’absence) (PR #1607)',
    changes: [
      '✅ Proposition: Daily Contracts — 3 quêtes quotidiennes cross-systèmes qui donnent une raison d’ouvrir aujourd’hui (sans punir l’absence) — livré automatiquement apres le merge de la PR #1607.',
    ],
  },
  {
    version: '5.22.14',
    date: '2026-12-04',
    title: 'Proposition: Crew Raids — boss de clan 100% async qui rend le mur lvl 30+ tombable ensemble (hook social sans chat) (PR #1604)',
    changes: [
      '✅ Proposition: Crew Raids — boss de clan 100% async qui rend le mur lvl 30+ tombable ensemble (hook social sans chat) — livré automatiquement apres le merge de la PR #1604.',
    ],
  },
  {
    version: '5.22.13',
    date: '2026-12-04',
    title: 'Proposition: Balance Remote Config — tuner l\'équilibrage depuis Supabase sans redéployer (vélocité LiveOps) (PR #1600)',
    changes: [
      '✅ Proposition: Balance Remote Config — tuner l\'équilibrage depuis Supabase sans redéployer (vélocité LiveOps) — livré automatiquement apres le merge de la PR #1600.',
    ],
  },
  {
    version: '5.22.12',
    date: '2026-12-04',
    title: 'Proposition: Idle Cap Ping — boucle de retour offline qui ramène le joueur quand ses gains plafonnent (win-back sans spam) (PR #1563)',
    changes: [
      '✅ Proposition: Idle Cap Ping — boucle de retour offline qui ramène le joueur quand ses gains plafonnent (win-back sans spam) — livré automatiquement apres le merge de la PR #1563.',
    ],
  },
  {
    version: '5.22.11',
    date: '2026-12-04',
    title: 'Proposition: Pixel Companion — un familier qui grandit avec le joueur (2e pilier de rétention sans nouveau mode de combat) (PR #1551)',
    changes: [
      '✅ Proposition: Pixel Companion — un familier qui grandit avec le joueur (2e pilier de rétention sans nouveau mode de combat) — livré automatiquement apres le merge de la PR #1551.',
    ],
  },
  {
    version: '5.22.10',
    date: '2026-12-04',
    title: 'Proposition: Telegram Mini App — packager Bitbrawler en TMA (funnel acquisition, auth réel = D1/D7 fiables, zéro P2W) (PR #1526)',
    changes: [
      '✅ Proposition: Telegram Mini App — packager Bitbrawler en TMA (funnel acquisition, auth réel = D1/D7 fiables, zéro P2W) — livré automatiquement apres le merge de la PR #1526.',
    ],
  },
  {
    version: '5.22.9',
    date: '2026-12-04',
    title: 'Proposition: Junkyard Ascension — paliers de difficulté opt-in (1-10) pour l\'endgame lvl 30+ (statut cosmétique capé, zéro P2W) (PR #1525)',
    changes: [
      '✅ Proposition: Junkyard Ascension — paliers de difficulté opt-in (1-10) pour l\'endgame lvl 30+ (statut cosmétique capé, zéro P2W) — livré automatiquement apres le merge de la PR #1525.',
    ],
  },
  {
    version: '5.22.8',
    date: '2026-12-04',
    title: 'Proposition: First Session Guarantee — training bot, niveau 2 garanti, premier lootbox uncommon et carte « DEMAIN » (D1, sans nouveau système) (PR #1521)',
    changes: [
      '✅ Proposition: First Session Guarantee — training bot, niveau 2 garanti, premier lootbox uncommon et carte « DEMAIN » (D1, sans nouveau système) — livré automatiquement apres le merge de la PR #1521.',
    ],
  },
  {
    version: '5.22.7',
    date: '2026-12-04',
    title: 'Proposition: Codex Field Ops — réactiver le PvE monstre lvl 5-29 comme source vivante du bestiaire (sans nouveau mode) (PR #1513)',
    changes: [
      '✅ Proposition: Codex Field Ops — réactiver le PvE monstre lvl 5-29 comme source vivante du bestiaire (sans nouveau mode) — livré automatiquement apres le merge de la PR #1513.',
    ],
  },
  {
    version: '5.22.6',
    date: '2026-12-04',
    title: 'Proposition: Combat Essence Faucet — une seule source pour les deux symptômes (shop injoignable #1301, idle sans économie #1264) (PR #1512)',
    changes: [
      '✅ Proposition: Combat Essence Faucet — une seule source pour les deux symptômes (shop injoignable #1301, idle sans économie #1264) — livré automatiquement apres le merge de la PR #1512.',
    ],
  },
  {
    version: '5.22.5',
    date: '2026-12-04',
    title: 'Proposition: Session Wrap — clôturer les 5 combats par un écran de fin utile (reset visible + prochain objectif), sans récompense ni nouveau système (PR #1511)',
    changes: [
      '✅ Proposition: Session Wrap — clôturer les 5 combats par un écran de fin utile (reset visible + prochain objectif), sans récompense ni nouveau système — livré automatiquement apres le merge de la PR #1511.',
    ],
  },
  {
    version: '5.22.4',
    date: '2026-12-04',
    title: 'Proposition: Eclipse Gateway — débloquer le 5e biome au lvl 60 via un boss sentinelle (le biome est codé mais unlockAt: () => false) (PR #1509)',
    changes: [
      '✅ Proposition: Eclipse Gateway — débloquer le 5e biome au lvl 60 via un boss sentinelle (le biome est codé mais unlockAt: () => false) — livré automatiquement apres le merge de la PR #1509.',
    ],
  },
  {
    version: '5.22.3',
    date: '2026-12-04',
    title: 'Proposition: Boss Phasing — quotient le raid boss en segments lisibles avec tells visuels (profondeur tactique, pas nerfs) (PR #1505)',
    changes: [
      '✅ Proposition: Boss Phasing — quotient le raid boss en segments lisibles avec tells visuels (profondeur tactique, pas nerfs) — livré automatiquement apres le merge de la PR #1505.',
    ],
  },
  {
    version: '5.22.2',
    date: '2026-12-04',
    title: 'Proposition: QA Combat Fleet — 3 combattants persistants (FRESH/MID/END) pour tripler les combats réels sans toucher au quota joueur (PR #1487)',
    changes: [
      '✅ Proposition: QA Combat Fleet — 3 combattants persistants (FRESH/MID/END) pour tripler les combats réels sans toucher au quota joueur — livré automatiquement apres le merge de la PR #1487.',
    ],
  },
  {
    version: '5.22.1',
    date: '2026-12-04',
    title: 'Proposition: Epic Offer Ladder — 391 offres épiques affichées, 0 achetées (l\'offre-phare du shop est structurellement hors de portée) (PR #1461)',
    changes: [
      '✅ Proposition: Epic Offer Ladder — 391 offres épiques affichées, 0 achetées (l\'offre-phare du shop est structurellement hors de portée) — livré automatiquement apres le merge de la PR #1461.',
    ],
  },
  {
    version: '5.22.0',
    date: '2026-12-04',
    title: 'feat: Comeback Visibility — badge SECOND WIND + carte QUÊTE DE RETOUR + badge profil (PR #1625)',
    changes: [
      '✅ feat: Comeback Visibility — badge SECOND WIND + carte QUÊTE DE RETOUR + badge profil — livré automatiquement apres le merge de la PR #1625.',
    ],
  },
  {
    version: '5.21.0',
    date: '2026-12-04',
    title: 'feat: Pixel Companion — panneau props-only (sprite, niveau, badge, journal, sélection) (PR #1652)',
    changes: [
      '✅ feat: Pixel Companion — panneau props-only (sprite, niveau, badge, journal, sélection) — livré automatiquement apres le merge de la PR #1652.',
    ],
  },
  {
    version: '5.20.0',
    date: '2026-12-04',
    title: 'feat: Combat Essence Faucet — constantes et helpers purs de calcul (#1318) (PR #1637)',
    changes: [
      '✅ feat: Combat Essence Faucet — constantes et helpers purs de calcul (#1318) — livré automatiquement apres le merge de la PR #1637.',
    ],
  },
  {
    version: '5.19.0',
    date: '2026-12-04',
    title: 'feat: Pixel Companion — feed/évolution avec pity et sink essence (utils) (PR #1650)',
    changes: [
      '✅ feat: Pixel Companion — feed/évolution avec pity et sink essence (utils) — livré automatiquement apres le merge de la PR #1650.',
    ],
  },
  {
    version: '5.18.0',
    date: '2026-12-02',
    title: 'feat(ui): PWA bord à bord, bottom-sheets, finition sprites, overlay d\'équipement (PR #1452)',
    changes: [
      '✅ feat(ui): PWA bord à bord, bottom-sheets, finition sprites, overlay d\'équipement — livré automatiquement apres le merge de la PR #1452.',
    ],
  },
  {
    version: '5.17.0',
    date: '2026-12-02',
    title: 'feat: amélioration graphismes, interfaces, moteur de jeu & background (PR #1451)',
    changes: [
      '✅ feat: amélioration graphismes, interfaces, moteur de jeu & background — livré automatiquement apres le merge de la PR #1451.',
    ],
  },
  {
    version: '5.16.0',
    date: '2026-11-30',
    title: 'feat(ui): palette « dark fantasy » — braises, oxblood, arcane (PR #1447)',
    changes: [
      '✅ feat(ui): palette « dark fantasy » — braises, oxblood, arcane — livré automatiquement apres le merge de la PR #1447.',
    ],
  },
  {
    version: '5.15.0',
    date: '2026-11-30',
    title: 'feat(ui): ambiance animée — étoiles, barres néon, glow rareté (PR #1446)',
    changes: [
      '✅ feat(ui): ambiance animée — étoiles, barres néon, glow rareté — livré automatiquement apres le merge de la PR #1446.',
    ],
  },
  {
    version: '5.14.0',
    date: '2026-11-30',
    title: 'feat(ui): refonte visuelle « midnight neon » (PR #1445)',
    changes: [
      '✅ feat(ui): refonte visuelle « midnight neon » — livré automatiquement apres le merge de la PR #1445.',
    ],
  },
  {
    version: '5.13.0',
    date: '2026-11-30',
    title: 'feat(ui): design-system pass — modales accessibles, onglets ARIA, primitives partagées (PR #1444)',
    changes: [
      '✅ feat(ui): design-system pass — modales accessibles, onglets ARIA, primitives partagées — livré automatiquement apres le merge de la PR #1444.',
    ],
  },
  {
    version: '5.12.0',
    date: '2026-11-30',
    title: 'feat: 2 nouveaux monstres + 5 items (tier niveau 28) (PR #1443)',
    changes: [
      '✅ feat: 2 nouveaux monstres + 5 items (tier niveau 28) — livré automatiquement apres le merge de la PR #1443.',
    ],
  },
  {
    version: '5.11.1',
    date: '2026-11-30',
    title: 'docs: v5.11.0 patch notes for campaign #1387 (PR #1441)',
    changes: [
      '✅ docs: v5.11.0 patch notes for campaign #1387 — livré automatiquement apres le merge de la PR #1441.',
    ],
  },
  {
    version: '5.11.0',
    date: '2026-11-29',
    title: 'QA Data Quality campaign — reliable balance signals',
    changes: [
      'QA balance reports now verify that recent test runs cover early, mid, and endgame player bands, so balance signals are not skewed by a single bracket.',
      'Invalid QA character builds are flagged and excluded from balance suggestions, preventing false alerts from broken test characters.',
      'QA win-rate confidence is now measured over a combat window with an explicit alert threshold, making balance signals clearer and more trustworthy.',
    ],
  },
  {
    version: '5.10.1',
    date: '2026-11-29',
    title: 'fix(idle): preserve offline XP and add content variants (PR #1440)',
    changes: [
      '✅ fix(idle): preserve offline XP and add content variants — livré automatiquement apres le merge de la PR #1440.',
    ],
  },
  {
    version: '5.10.0',
    date: '2026-11-29',
    title: 'feat: QA analytics — CI 95% sur fenêtre de combats et seuil d\'alerte explicite (PR #1439)',
    changes: [
      '✅ feat: QA analytics — CI 95% sur fenêtre de combats et seuil d\'alerte explicite — livré automatiquement apres le merge de la PR #1439.',
    ],
  },
  {
    version: '5.9.5',
    date: '2026-11-27',
    title: 'fix(ci): auto-dev sans force-push inutile, /oc en fin de ligne, majeures jamais dispatchées (PR #1429)',
    changes: [
      '✅ fix(ci): auto-dev sans force-push inutile, /oc en fin de ligne, majeures jamais dispatchées — livré automatiquement apres le merge de la PR #1429.',
    ],
  },
  {
    version: '5.9.4',
    date: '2026-11-24',
    title: 'Proposition: Codex Rewards — gonfler le bestiaire instrumenté hier (#1294) en 2e pilier de rétention long-terme (silhouettes, jalons kills, jackpot découverte) (PR #1426)',
    changes: [
      '✅ Proposition: Codex Rewards — gonfler le bestiaire instrumenté hier (#1294) en 2e pilier de rétention long-terme (silhouettes, jalons kills, jackpot découverte) — livré automatiquement apres le merge de la PR #1426.',
    ],
  },
  {
    version: '5.9.3',
    date: '2026-11-23',
    title: 'fix(qa-bot): la flotte QA est monopolisée par QA-END (5 runs/9) et sort de sa bande de niveau — plus aucun combattant boss-capable depuis le 19/11 (PR #1425)',
    changes: [
      '✅ fix(qa-bot): la flotte QA est monopolisée par QA-END (5 runs/9) et sort de sa bande de niveau — plus aucun combattant boss-capable depuis le 19/11 — livré automatiquement apres le merge de la PR #1425.',
    ],
  },
  {
    version: '5.9.2',
    date: '2026-11-23',
    title: '🤖 Pipeline agents fiabilisée + merge manuel',
    changes: [
      '🛡️ REVIEWER — le reviewer GitHub Actions relit toujours chaque PR (CI verte) mais ne merge plus automatiquement : approbation / changements demandés, puis merge manuel par le mainteneur.',
      '📝 PATCH NOTES AUTO — chaque PR mergée sur master met à jour les notes de version de la homepage via un workflow dédié, puis pousse sur master pour redéployer automatiquement Cloudflare Pages.',
      '🧭 TECH-LEAD — dispatch des issues « Proposition » légères (ajout automatique de /oc) ; les propositions majeures / Effort 4+ restent à la main.',
      '🔧 AGENTS — correction du rebase sur branche obsolète (repart de master si plus de PR ouverte) et des droits de push sur .github/workflows/*.yml.',
      '🎛️ MODÈLES — les slugs des agents sont configurables par variables de dépôt GitHub (AGENT_MODEL_PRIMARY/SECONDARY/TERTIARY), sans modifier les workflows.',
      '🔎 REVIEWER — chaine de modèles dédiée REVIEWER_MODEL_* (defaut : iceman/hy4) ; merge automatique des PR à faible impact (CI verte + revue OK), les gros changements restent au merge manuel.',
    ],
  },
  {
    version: '5.9.1',
    date: '2026-11-22',
    title: '⛰️ Mountain redesign, nouveau boss lvl 40 et progression boss/biomes',
    changes: [
      '⛰️ BIOME MOUNTAIN REDESIGN — nouveau décor montagne en idle (pics enneigés, brume, pins, neige) distinct des Plaines.',
      '🗿 STONE COLOSSUS (LVL 40) — nouveau boss intermédiaire entre Void Titan et Frostpeak Monarch. Le vaincre débloque le biome Mountain. Difficulté renforcée pour un vrai palier de progression.',
      '❄️ FROSTPEAK MONARCH (LVL 60) — boss de palier 60, visible dans l’UI boss mais verrouillé tant que le niveau 60 / prérequis ne sont pas atteints ; le vaincre débloque le biome Frostpeak.',
      '🔒 BIOMES VERROUILLÉS — impossible de sélectionner un biome non débloqué (UI + garde côté logique). Progression : Void Titan → Volcanic, Stone Colossus → Mountain, Frostpeak Monarch → Frostpeak.',
      '🌒 BIOME ECLIPSE PRÉPARÉ — slot du dernier biome ajouté, verrouillé jusqu’au futur boss endgame.',
      '🌄 TRANSITION BIOME — changer de biome en idle met à jour immédiatement l’ambiance et fait apparaître un monstre du nouveau biome, avec une transition visuelle douce.',
      '❤️ PV RÉTABLIS — les PV du personnage remontent à fond entre chaque combat de boss et chaque combat PvP.',
      '👑 BOSS SINGLE-ATTEMPT — les PV du boss remontent à fond entre chaque tentative ATTACK BOSS ; la difficulté a été ajustée pour des duels lisibles, avec pity conservé.',
      '🛠️ FIX PROGRESSION BOSS — correction du merge de progression multi-boss (Stone Colossus/Frostpeak) pour éviter les déblocages de biome incorrects.',
      '🛡️ PVP & DÉFENSE — récompenses XP/Essence quand tu défends avec succès (même contre auto/bot), quasi nul en défaite défensive. Journal PvP/défense détaillé affiché AU-DESSUS du bouton FIGHT (attaques + défenses, résultat, adversaire, heure, gains), avec scroll interne uniquement pour le journal : la scène PvE/PvP ne défile plus.',
      '🔊 SOUND DESIGN — clics/boutons plus clairs et impacts de combat plus punchy en PvP comme en boss (hit/crit/magie/contre/raté).',
      '🧪 QA & TESTS — bot QA vérifie onglets PVE/PVP/BOSS, sélecteur boss, sélecteur biome verrouillé/débloqué, gains/min Essence/XP ; tests renforcés.',
    ],
  },
  {
    version: '5.9.0',
    date: '2026-11-22',
    title: '👑 Boss dédié, Frostpeak lvl 40, biomes au choix et PvP plus gratifiant',
    changes: [
      '📱 ONGLET ARÈNE — barre mobile PVE / PVP / BOSS en bas de l’écran : plus de flip/swipe, un tap suffit pour changer de mode.',
      '👑 ÉCRAN BOSS DÉDIÉ — héros face au boss, barre de HP, duel de stats, estimation de victoire/défaite, dégâts moyens, attaques estimées et récompenses SLAY / DEFEAT avant d’attaquer.',
      '🏔️ FROSTPEAK MONARCH (LVL 40) — nouveau boss glace/sommet débloqué après le 1er kill du Void Titan. Visible dès la victoire sur le Titan, verrouillé jusqu’au lvl 40 avec son propre design.',
      '⚔️ CHOIX DU BOSS — tu peux t’entraîner sur le Void Titan pour accumuler des récompenses ou défier Frostpeak quand il est débloqué. Les récompenses de farm du Void Titan sont plus généreuses (consolation quotidienne relevée).',
      '🗺️ BIOMES SÉLECTIONNABLES — choisis ton biome idle parmi ceux débloqués (Plains, Volcanic, Mountain, Frostpeak). Fini le retour forcé au premier biome : ton choix est mémorisé.',
      '💎 GAINS PAR BIOME — chaque biome a son multiplicateur de récompenses ; l’Essence/min et l’XP/min s’affichent en temps réel selon biome, équipement et stats.',
      '⚔️ PVP PLUS GRATIFIANT — les victoires PvP rapportent beaucoup plus, avec un bonus renforcé selon le niveau de l’adversaire et une essence de victoire qui récompense le risque.',
    ],
  },
  {
    version: '5.8.2',
    date: '2026-10-19',
    title: '📖 Compendium — bestiaire et armurerie à collectionner sans toucher à la balance',
    changes: [
      '📖 COMPENDIUM — un nouvel onglet dans les réglages rassemble ta collection permanente, accessible à tous les niveaux.',
      '👾 BESTIAIRE — une carte par monstre (11 créatures, dont les 3 exclusives volcaniques) : silhouette « ??? » tant que tu ne l’as jamais croisé, puis nom, élément, spécialité et kills cumulés.',
      '🗡️ ARMURERIE — chaque objet du jeu possède sa fiche : icône, rareté et slot une fois découvert, indice de voisinage pour les objets encore inconnus.',
      '📊 PROGRESSION — un pourcentage de collection globale et un compteur par onglet (Bestiaire / Armurerie) pour voir ce qu’il te reste à débloquer.',
      '🔔 DÉCOUVERTES — un toast « Nouveau : X débloqué ! » s’affiche dès qu’un monstre ou un objet rejoint ta collection.',
      '⚖️ ZÉRO POWER CREEP — lecture seule pour cette version : aucun bonus de stats, aucune migration, la collection se remplit simplement en jouant.',
    ],
  },
  {
    version: '5.8.1',
    date: '2026-10-19',
    title: '⚖️ XP win/loss — une défaite contre un adversaire plus fort ne vaut plus une quasi-victoire',
    changes: [
      '⚖️ BONUS D’ADVERSAIRE ASYMÉTRIQUE — le bonus de niveau de l’adversaire reste plafonné à +50% sur une victoire, mais tombe à +15% maximum sur une défaite.',
      '🎯 RATIO RESPECTÉ — le ratio XP victoire/défaite remonte vers le 3:1 du design (90/30), au lieu de récompenser les défaites à ~59% d’une victoire.',
      '🛡️ MALUS INCHANGÉ — perdre contre un adversaire plus faible reste pénalisé jusqu’à -50%.',
    ],
  },
  {
    version: '5.8.0',
    date: '2026-10-18',
    title: '🎨 Direction artistique v2 — personnages lisibles, équipement porté, animations vivantes',
    changes: [
      '💪 ANATOMIE LISIBLE — each sprite now draws real arms and fists in skin tone with shading; the hand anchors derive from the sprite instead of magic constants, so held items finally sit in a hand.',
      '🗡️ WEAPONS ARE HELD — the guard crosses the fist and the blade rises above the hand for every weapon kind (blade, blunt, polearm, bow, staff), with no overlap on the head.',
      '🛡️ LAYERED ARMOUR — chestplate, pauldrons and waist band are layered over your clothes using trim/accent ramps, so trousers, boots and your character colours stay visible (no more full-body paint).',
      '💎 ACCESSORIES ANCHORED — gemstones now hang from a visible support (chain, ring, cape or headband) instead of floating on the torso.',
      '🏃 LIVING ANIMATIONS — run is now 6 frames (contact/pass), idle breathes and blinks, attack is 5 beats (windup → impact → recovery), plus recoil on hit and a real victory celebration; secondary motion (weapon, hair) follows one frame behind.',
      '🌑 ARENA SCENE v2 — the fighter now casts a ground shadow and each biome applies its own lighting to the scene.',
      '🎒 EQUIPMENT UI — clearer slot cards, crisp nearest-neighbour enlarged icons and rarity frames, with an equipped-vs-bag comparison.',
      '🖼️ ART PREVIEW TOOL — `npm run art:sheet` renders a PNG sprite sheet (every animation state × loadouts × seeds) for human before/after review.',
      '2302 tests passing across 138 test files.',
    ],
  },
  {
    version: '5.7.4',
    date: '2026-09-17',
    title: '🎯 Overlays anatomiques v2 — fini la rotation, chaque item à sa place',
    changes: [
      '🗡️ ARMES DROITES — fini la rotation 45° qui éparpillait les haches : l’arme se tient verticale à droite du bras, base à hauteur de main.',
      '💎 BIJOUX CENTRÉS — joyaux et pendentifs ancrés au centre fixe du visage, plus jamais décalés par les cheveux.',
      '🔮 ORBE DÉGAGÉ — flotte à droite de la tête, centré verticalement, sans chevaucher ni les cheveux ni l’arme.',
    ],
  },
  {
    version: '5.7.3',
    date: '2026-09-17',
    title: '🎯 Overlays anatomiques — chaque item à sa place',
    changes: [
      '🎯 ANCRAGE ANATOMIQUE — le moteur détecte tête, torse, mains et pieds sur ton sprite : chaque overlay suit ta morpho, plus rien ne flotte.',
      '🗡️ LAMES EN DIAGONALE — épées et dagues brandies vers le haut-droit, garde pile dans la main ; arcs et bâtons tenus verticalement.',
      '🛡️ PLASTRON AJUSTÉ — l’armure épouse ton torse, avec gemme centrée et rivets de contour.',
      '💎 COLLIER SANS FLOTTEMENT — chaîne et pendentif posés sur le haut du torse, joyau de casque centré.',
    ],
  },
  {
    version: '5.7.2',
    date: '2026-09-17',
    title: '🛡️ Équipement v2 — armes en main, armures lisibles, persos x1.15',
    changes: [
      '🗡️ ARMES EN MAIN — le vrai pixel art de ton arme (×2) dans la main du perso, ancré dynamiquement quelle que soit la morpho.',
      '🛡️ ARMURES LISIBLES — plastron acier damassé avec gemme élémentaire, heaumes, bottes, brassards, bouclier en main gauche.',
      '💎 ACCESSOIRES VISIBLES — pendentifs au cou avec chaînette, orbes flottants, broches, couronnes serties.',
      '✒️ FINITION ENCRE — contours assombris sur tous les overlays, joyaux brillants préservés.',
      '🔍 PERSOS AGRANDIS x1.15 pour mieux admirer ton stuff.',
    ],
  },
  {
    version: '5.7.1',
    date: '2026-09-16',
    title: '👾 SNES newave — outline, dither, Game Boy mode, 60fps',
    changes: [
      '👾 DIRECTION 2D ASSUMÉE — fini le biseau 3D : contour encre bleu nuit, dithering damier SNES sur les aplats, reflet anime sur les cheveux.',
      '⚡ FLUIDE — sprites mis en cache (1 dessin par sprite), glow fondu dans le canvas (plus de filtre CSS coûteux), composants mémoïsés.',
      '🌊 Auras fondues dans le sprite : les boss rayonnent sans ramer, même sur mobile.',
    ],
  },
  {
    version: '5.7.0',
    date: '2026-09-16',
    title: '🧬 Moteur sprite 16-bit — canvas, ombrages, équipement visible',
    changes: [
      '🧬 NOUVEAU MOTEUR 16-BIT — les combattants passent en 24×36 avec ombrages automatiques, reflets, ceinture et bottes détaillées, 3 morphologies (slim / standard / large).',
      '🎨 RENDU CANVAS — un canvas par sprite au lieu de centaines de rect SVG : interface plus fluide, même sur mobile.',
      '🗡️ ÉQUIPEMENT VISIBLE — arme, armure et accessoire équipés apparaissent sur ton personnage, bordure couleur rareté.',
      '🌊 AURA ÉLÉMENTAIRE — les boss rayonnent de leur élément (le MONARQUE ABYSSAL brille en bleu eau).',
      '🧍 NOUVEAU CHOIX BUILD à la création : slim, standard ou large, aperçu instantané en 16-bit.',
      '👹 Monstres et boss aussi rendus en canvas, avec aura pour les raids.',
    ],
  },
  {
    version: '5.6.0',
    date: '2026-08-31',
    title: '👑 ABYSSAL MONARCH — le Titan de la Faille Abyssale (lvl 58+, biome)',
    changes: [
      '👑 NOUVEAU BOSS : ABYSSAL MONARCH — débloqué au lvl 58 après avoir vaincu le VOID TITAN (1 kill requis). Thème Faille Abyssale : trench obsidienne, lueurs bioluminescentes, runes ambre.',
      '⚔️ BOSS BEAUCOUP PLUS ROBUSTE : lvl player+4 (vs +2), stats ×1.55 (vs 1.20), HP pool ×24 (vs 12) — ~26k HP à 1k maxHp, médiane 8-10 jours vs 3 jours pour le Titan. Impossible à one-shot, la Faille se creuse chaque jour.',
      '💰 RÉCOMPENSE JUICY : XP ×9.0 (≈3.7k à lvl 60 vs 1.6k Titan, 2.25×) + 180 essence (3×) + cache abyssal garanti. Le kill abyssal vaut ~3.5% d’un niveau 60.',
      '🌊 NOUVEAU BIOME : ABYSSAL RIFT — remplace Volcanic une fois débloqué. Monstres exclusifs Chimera / Dragon Spawn / Wraith (pool sombre), terrain abyssal animé, fond data-driven (ABYSSAL_RIFT_BACKGROUND).',
      '🧩 Moteur raid multi-boss : bossUtils générique (bossId), biomes priorisés (abyssal > volcanic > plains), progression persistante multi-boss dans boss_progress (map), rétro-compat legacy.',
      '🎮 UI : ActionPanel affiche sélecteur VOID TITAN / ABYSSAL MONARCH quand débloqué, HP strip + pips + hint récompense or-bleu, SceneBackground + CombatView supportent le nouveau boss.',
    ],
  },
  {
    version: '5.5.1',
    date: '2026-08-23',
    title: '🔔 Level-up FX — plus jamais de boucle',
    changes: [
      '⏱️ Annonces de niveau limitées à une toutes les 8 s max : les niveaux gagnés entre deux annonces sont agrégés (« +N niveaux »).',
      '🌙 Aucun FX page cachée ; au retour la popup welcome-back récapitule tout.',
      '🧠 Pipeline documenté dans docs/LEVELUP_FX.md (garde-fous anti-régression inclus).',
      '🐛 Idle tick/catch-up ne peuvent plus régresser un niveau/XP plus frais (guard charRef).',
      '⚖️ Early-game XP: suppression de l\'aplanissement (paliers 120/376/746/1194 dès le niveau 1) — un niveau tous les ~5-15 kills au lieu de chaque monstre, fini le spam d\'annonces.',
    ],
  },
  {
    version: '5.5.0',
    date: '2026-08-23',
    title: '🜁 Essence economy rebalanced — the shop is a goal again',
    changes: [
      '📉 Idle essence curve flattened: BASE_RATE 0.2 → 0.12 and level scaling ×0.08/level → ×0.03/level — late-game income grows sub-linearly instead of exploding.',
      '🌙 Offline (cron-processed) kills now earn only 15% of the watching rate (mirrors the XP offline philosophy): leaving the tab closed all night no longer buys the whole shop.',
      '⏱️ Idle cron window 10 min → 65s: offline progression ticks every minute via cron-job.org instead of 10-min batches.',
      '🛍️ Shop prices unchanged (20/40/35/60, reroll 10) — full shop now takes days of mixed play instead of ~30 min of AFK.',
      '🐛 Fixed: shop 2nd card unbuyable at LVL≥10 (epic-replacement position/config index mismatch), stale essence balance after idle sync on shop & forge actions, XP lost on logout/device switch, stale service worker serving outdated bundles.',
    ],
  },
  {
    version: '5.4.2',
    date: '2026-08-20',
    title: '🤖 Bot population & activity drastically reduced — Supabase free tier safe',
    changes: [
      '🚫 GROWTH_CHANCE 0.5 → 0: no more spontaneous bot creation every other run — the population drift (~6 bots/day) is stopped.',
      '📉 Starter reserves reduced: MIN_LVL1_BOTS 10→3, MIN_LVL1_PROTECTED 5→3, LVL1_RESERVE_PER_HUMAN 1.5→0.5, LVL1_RESERVE_BUFFER 6→2, MIN_POPULATION 2→1.',
      '💤 Activity near idle floor: ACTIVITY_RATE 0.20→0.08 and MAX_FIGHTS_PER_RUN 2→1 — most bots rest most runs, at most 1 PvE fight per run per bot.',
      '⚡ Cuts bot-engine DB writes (fights, incoming histories, spawns) by roughly an order of magnitude while keeping a playable opponent pool for new players.',
      '1483 tests passing across 99 test files.',
    ],
  },
  {
    version: '5.4.1',
    date: '2026-08-17',
    title: '⚔️ PvE & idle monsters rebalanced — fights are winnable again',
    changes: [
      '⚖️ PvE monster stats rebalanced: STAT_MULTIPLIER 20→1 and HP_MULTIPLIER 22→1 (raw monster stats now sit at ~player level, challenge comes from fighting 3 levels above your own).',
      '🐉 Before this fix the idle/PvE monsters were mathematically unbeatable: a level 1-30 player dealt ~20 min-clamp damage against 2000-8000 HP pools — 71 idle fights, 0 wins in QA data.',
      '🎯 Target win rates now: active PvE 70-85%, idle 40-70% — early-game players can progress through monsters again.',
      '1443 tests passing across 99 test files.',
    ],
  },
  {
    version: '5.4.0',
    date: '2026-08-09',
    title: '🌋 Biome engine — the volcanic biome makes idle PvE alive',
    changes: [
      '🌋 NEW VOLCANIC BIOME — unlocked from your very first boss kill (no more static backdrop): the scenery now scrolls in parallax (volcanoes, lava flows, drifting ash and animated embers) so your hero visibly advances through a living, brighter world.',
      '🔥 Biome-exclusive monsters — while the volcanic biome is active you only meet fire creatures: Magma Golem (earth tank), Lava Hound (fire glass cannon) and Cinder Imp (fire mage), each with fresh 16×16 pixel art and calibrated stats.',
      '🗺️ Data-driven biome engine — new src/data/biomes.ts registry: each biome declares its scrolling background, monster pool and unlock condition. Next biomes (forest, desert, abyss…) can be added without touching any component.',
      '🎨 BiomeTerrain — new animated canvas backdrop (deterministic seed, rAF + ramp-up) replacing the dark static volcanic fill from PR #660 with a brighter, flowing volcano scene.',
      '1365 tests passing across 99 test files.',
    ],
  },
  {
    version: '5.3.2',
    date: '2026-08-07',
    title: '🤖 Bot merge pipeline hardening — PRs auto reviewées & mergées en continu',
    changes: [
      '🛠️ Les PRs générées automatiquement sont désormais toujours reviewées et mergées par le Reviewer : opencode.yml re-déclenche CI sur la branche de la PR même quand le commit de tête est un marqueur [skip ci] (qui faisait stagner les PR jusqu\'au sweep quotidien).',
      '🛡️ Le Reviewer reste la seule autorité de merge : quand une PR ne porte aucun check CI, il exécute lui-même la validation complète (lint, tsc, tests, build) sur la branche avant de merger.',
      '1280 tests passing across 96 test files.',
    ],
  },
  {
    version: '5.3.1',
    date: '2026-08-06',
    title: '👑 Raid Boss window — dedicated void background & no more matchmaking shell',
    changes: [
      '🎨 La fenêtre de combat du boss a sa propre identité — plus de style matchmaking : bordure & glow thématiques (violet abyssal), tag RAID BOSS en coin, et le fond « Void Abyss » : champ d\'étoiles scintillantes, rochers du néant en lévitation, runes corrompues et volutes d\'âmes.',
      '🧩 Moteur de fonds data-driven — chaque futur boss déclare son background dans BOSS_ASSETS (gradient, accent, éléments) : le rendu est automatique, zéro changement dans CombatView ou le CSS de fenêtre.',
      '1268 tests passing across 95 test files.',
    ],
  },
  {
    version: '5.3.0',
    date: '2026-08-04',
    title: '🐉 Raid Boss PvE — VOID TITAN, the persistent HP-pool raid!',
    changes: [
      '🐉 RAID BOSS — débloqué au niveau 30 : en mode PvE, le bouton FIGHT attaque directement le VOID TITAN, un boss unique au sprite 8-bit (plus de toggle BOSS, pas de fenêtre de matchmaking).',
      '⚔️ 5 attaques par jour — jauge indépendante du PvP/PvE, rechargée chaque nuit (minuit, heure de Paris).',
      '💀 HP pool persistant — le boss garde les dégâts subis entre vos attaques et entre les jours. Pas de régénération : chaque point de dégât compte.',
      '🏆 Kill = nouveau cycle — quand le pool tombe à zéro, le boss est terrassé : XP massive (4× un combat normal) + 60 essence, puis un nouveau cycle plus coriace commence.',
      '📈 Boss évolutif — ses stats (1.2×) et son niveau (playerLevel + 2) suivent votre progression : le raid reste un défi à tous les niveaux.',
      '❌ Les attaques ratées ne comptent pas comme défaites — seuls les kills entrent au compteur de victoires.',
      '1264 tests passing across 94 test files.',
    ],
  },
  {
    version: '5.2.0',
    date: '2026-08-03',
    title: '🔔 Push Notifications & Session Reminders — the retention lever n°1 of idle games',
    changes: [
      '🔔 Push opt-in — the "Se rappeler de moi" banner invites players to enable web notifications when the game loads.',
      '🔥 Streak in danger — auto reminder: "Ton streak de N jours expire dans 12h!" when a player has been away for over 24h.',
      '🎁 Daily lootbox ready — a reminder tells players their fresh daily lootbox is waiting.',
      '⚔️ New event alert — a push is sent when an active event starts.',
      '⏱️ Anti-spam — at most 1 reminder per day, synchronized with the daily reset clock, so nudges never feel intrusive.',
      '📲 Native Web Push built on the Push API + VAPID keys and handled by the Service Worker (works even in background on mobile).',
      '💾 Subscription persisted per character via Supabase (push_endpoint / push_keys) and auto-restored at login.',
      '1207 tests passing across 90 test files.',
    ],
  },
  {
    version: '5.1.0',
    date: '2026-07-09',
    title: 'Essence Economy & Shop Balance — data-driven pricing, epic daily item, shop reroll, essence hard cap',
    changes: [
      '🔬 QA bot now tracks essence metrics: essence gained via salvage, spent at shop, and balance before/after each run for data-driven economy tuning.',
      '🛒 Shop offerings and purchases tracked by QA bot — item rarities, prices, and purchase behavior are now recorded for analysis.',
      '✨ 1 epic item guaranteed per day in the 8-Bit Emporium shop rotation alongside the regular 3 offers.',
      '🔄 Shop reroll feature: spend 25 essence to refresh all 3 daily shop offers for a chance at better loot.',
      '💰 Data-driven shop price reduction: offers now cost 150/250/350 essence (down from 200/350/500) based on QA data analysis.',
      '⚖️ Essence salvage yields rebalanced: rare 75→50, epic 250→80, legendary 1000→400 for a healthier sink-to-source ratio.',
      '1151 tests passing across 88 test files.',
    ],
  },
  {
    version: '5.0.0',
    date: '2026-07-05',
    title: '8-Bit Emporium, PvE Engagement Boost, early progression overhaul',
    changes: [
      '🏪 8-Bit Emporium (Shop) : nouvel onglet dans la Forge — achète items, équipement et ressources contre de l\'essence. 3 offres quotidiennes avec raretés communes à épiques.',
      '🏅 Système de médailles PvE : 16 médailles de chasseur (8 monstres × 2 paliers : 5/25 kills), 3 médailles de streak PvE (3/5/10 victoires consécutives), 6 médailles de haute progression (niveaux 30/50/75/100/150/200).',
      '🐾 Tracking de monstres : chaque combat PvE enregistre le monstre affronté. Les kills sont cumulés et débloquent les médailles de chasseur automatiquement.',
      '🔓 Progression déverrouillée dès le level 1 : PvP et Forge accessibles immédiatement. Les joueurs peuvent améliorer leur stuff et combattre en arène dès la création du personnage.',
      '⚡ Courbe XP early-game (EARLY_SHIFT=2) — les niveaux 1-4 ne coûtent que 120 XP chacun (au lieu de 120/376/746/1209). Le level 5 est atteignable en ~2 jours au lieu de 5-6.',
      '💎 Essence doublée en early game : BASE_RATE 0.1→0.2, LEVEL_SCALE 0.05→0.08. Les nouveaux joueurs accumulent 2× plus d\'essence dès les premiers combats.',
      '🎯 PvE XP buffé : XP_MODIFIER 0.60→0.80 (80% du PvP). Les combats PvE sont désormais aussi gratifiants que le PvP.',
      '🤖 QA bot adapté : persistance cross-day du personnage, détection des niveau gates, capture des noms de monstres dans pve_data.monsters_faced, skip des features verrouillées.',
      '1066 tests passants, 85 test files, build zéro warning.',
    ],
  },
  {
    version: '4.2.0',
    date: '2026-07-04',
    title: 'XP/essence rebalance, static PixelCharacter, container-scale combat animations',
    changes: [
      'XP curve rebalancing: XP_WIN 125→90, XP_LOSS 50→30, PvE modifier 0.85→0.60, idle modifier 0.50→0.35.',
      'Essence idle nerf: BASE_RATE 0.2→0.1, LEVEL_SCALE 0.08→0.05. Soft cap 500→250.',
      'AnimatedPixelCharacter supprimé — retour au PixelCharacter statique en PvP et idle runner (plus d\'animation de bras/jambes).',
      'Container-scale combat animations: idle bob (translateY 1px), attack lunge (translateX ±5-7px), hit squash (scaleX/Y).',
      'Tests mis à jour : 978 tests passants, 81 test files.',
    ],
  },
  {
    version: '4.1.0',
    date: '2026-06-28',
    title: 'PvP combat animation overhaul — defeat collapse, ground shadows, enriched particles, XP popup, screen shake & AnimatedPixelCharacter',
    changes: [
      'PvP combat animations upgraded to match PvE quality: 13 animation improvements across all phases.',
      'Defeat collapse animation on losing fighter: scale-bounce-shrink-fade with rotation (.defeatCollapse keyframe, 600ms).',
      'Ground shadows on both fighters (.fighter-shadow: ellipse radial gradient, shrinks on defeat for depth cue).',
      'AnimatedPixelCharacter replaces static PixelCharacter for PvP — running/attacking/dead states with 80ms frame timer.',
      'Enriched combat particles: hit_ring + dust on crit, dust on hit, hit/magic/crit explicit types on damage-less actions.',
      'Spark particles on fighter VS entrance (both sides, 3 sparks each).',
      'XP popup float animation on victory: +N XP text with .result-xp-popup class (pop in + float up, 2s).',
      'Screen shake on defeat/draw result (.combat-result-shake, 250ms shake on .combat-result container).',
      'Victory particles on result: xp_star (5) + spark (3) burst on winning side.',
      'All animations include @include small-mobile responsive variants (reduced intensity, smaller font).',
      '13 new TDD tests covering defeat classes, particle emission types, ground shadows, entrance sparks, XP popup class, screen shake presence, and victory particle bursts.',
      '799 tests passing across 73 test files.',
    ],
  },
  {
    version: '4.0.0',
    date: '2026-06-28',
    title: '17 new items, upgrade fix, lootbox double-roll fix & water element',
    changes: [
      '17 new items added across all 10 tiers: 6 weapons (tidal blade, hunter bow, thunder bow, wand of storms, sun spear, dusk blade), 5 armor (shadow cloak, aqua shield, golem plate, celestial robe, shadow boots), 6 accessories (spirit orb, tsunami orb, storm amulet, life amulet, phoenix talisman, eternal crown).',
      'All 6 elements now covered: water element items (tidal blade, aqua shield, tsunami orb) join fire/wind/earth/light/dark.',
      'Legendary items expanded: Thunder Bow (lvl 5), Eternal Crown (lvl 8), Doom Scythe (lvl 10) — 3 legendaries across 3 endgame tiers.',
      'Tier 10 expanded from 1 to 3 items: Voidreaper (epic), Doom Scythe (legendary), Aegis Plate (epic) for proper endgame loadout variety.',
      'Equipment upgrade fix: applyEquipmentToCharacter now reads character.itemUpgrades, so forge upgrade bonuses (STR, VIT, HP, etc.) apply in combat.',
      'Lootbox double-roll fix: server revalidation + optimistic lock prevents duplicate rare items being rolled simultaneously.',
      'Forge essence rounding: .toFixed(2) applied consistently across SalvagePanel, FusionPanel, UpgradePanel, and ArenaHeader for fractional essence display.',
      'Lootbox weight adjustment for level 10+: increased rare (0.25→0.30), epic (0.08→0.12), legendary (0.008→0.015) for better endgame rewards.',
      '781 tests passing across 71 test files.',
    ],
  },
  {
    version: '3.6.0',
    date: '2026-06-28',
    title: 'QA overhaul — idle PvE/PvP observation, offline gains & enriched stats',
    changes: [
      'QA bot fully rewritten: 30s idle PvE combat observation (monster phases, XP popup, streak banner, level-up FX), then PvP fights.',
      'New efficiency panel parsing: essence/min, next-level ETA, power/speed/magic ratios, streak bonus — all captured per run.',
      'Essence badge verification: fractional value read from header (e.g. 💎 0.53) confirming .toFixed(2) display.',
      'Level-up FX detection: .glow-levelup class + .levelup-float-text verified in-scene (no overlay).',
      'Offline gains popup test: page reload triggers .idle-offline-notification, data captured and claimed automatically.',
      'Legacy overlay verification: asserts .level-up-pop-overlay and .stat-points-badge are permanently absent.',
      'Fight timeout watchdog added: hard 95s cap prevents indefinite fight hangs (outlier detection).',
      'PvE monster difficulty rebalanced: STAT_MULTIPLIER 2.5→3.5, HP_MULTIPLIER 3.0→4.0 for tougher idle encounters.',
      'Idle PvE XP buffed: XP_MODIFIER 0.35→0.50 to compensate for harder monsters and sustain progression.',
      'QA data collection gaps fixed: PvE monsters captured from .result-sub element, equipment from loadout slots, streak from indicator.',
      '5 new monsters: Slime (water, lvl 1-8), Wolf (fire, lvl 5-18), Skeleton (dark, lvl 10-28), Chimera (fire, lvl 20-40), Dragon Spawn (fire, lvl 30-50).',
      'Level-based monster selection: min/max player level per monster — early players face Slimes, mid Wolves/Skeletons, endgame Chimeras/Dragon Spawns.',
      'Goblin/Ogre/Wraith remain at all levels. Dragon Spawn is the toughest: base 100 HP, 2.5 VIT growth, lvl 30+.',
      '802 tests passing across 71 test files.',
    ],
  },
  {
    version: '3.5.0',
    date: '2026-06-25',
    title: 'Auto level-up — stat allocation by archetype + in-scene FX',
    changes: [
      'Level-up popup removed entirely — points auto-allocate on level-up with archetype-weighted stat selection (STR→bruiser, VIT→tank, DEX→rogue, INT→mage, LUK→lucky, FOC→zen).',
      'Archetype-based allocation weights: primary stat 3x, secondary 1.5x, others 0.5x for distinctive builds that reinforce playstyle.',
      'Visual FX on level-up: gold glow on character (0.8s .glow-levelup), xp_star particles burst, floating "⬆ LVL X!" text that fades up.',
      'No more stat point badge in header — allocation is instant and seamless.',
      'Offline level-up gains now trigger the same in-scene FX when reconnecting (recentLevelUp signal).',
      '771 tests passing across 69 test files.',
    ],
  },
  {
    version: '3.4.0',
    date: '2026-06-21',
    title: 'Equipment Forge — essence salvage, item fusion & stat upgrades',
    changes: [
      'Salvage system: dismantle unwanted items into essence currency (common→epic yield scaling).',
      'Fusion system: combine 3 items of same rarity to forge a higher-rarity item, with 10% lucky proc chance for +2 tier jump.',
      'Upgrade system: spend essence to boost a stat on any item, up to +5 levels with escalating costs.',
      'Essence soft-cap at 500, displayed in a purple counter in the arena header.',
      'Dedicated Forge page (/forge) with SalvagePanel, FusionPanel, and UpgradePanel — lazy-loaded for performance.',
      'Pixel-animated forge effects: salvage dissolution particles, fusion swirl, upgrade glow, lucky proc sparks.',
      'Fusion yields items from the global pool matching the target rarity — no fixed recipes, pure chance.',
      'Salvage essence values: common=5, uncommon=15, rare=40, epic=120, legendary=360 — balanced to keep fusion meaningful.',
      'Fusion costs scale by rarity: common=5 essence, uncommon=15, rare=40, epic=120 — prevents infinite rare loops.',
      '764 tests passing across 70 test files.',
    ],
  },
  {
    version: '3.3.0',
    date: '2026-06-21',
    title: 'Terrain overhaul — anti-tearing, larger detailed elements, depth layers & slower scroll',
    changes: [
      'TEARING FIXED: scroll offset locked to integer pixels (scrollPx = Math.round(groundScroll)) — all elements (trees, grass, flowers, mushrooms, bushes, stones, clouds) now render on the same pixel grid.',
      'ELEMENTS ENLARGED: trees upgraded to 6px/cell with 5 detailed patterns (10-11 rows) and highlight colors. Grass tile doubled to 64×10px with 4-color blades.',
      'DEPTH STONES: 4 parallax layers of random-sized stones (3-8px with shadow/highlight) scattered across the ground for depth perception.',
      'MUSHROOMS: two depth variants — tiny (4×4 cell=3, 0.5x scroll) at back, medium (5×4 cell=3, 1.0x scroll) in foreground, both with proper cap/stem colors.',
      'FLOWERS: redesigned with 5-part bloom (center 4px + 4 petals + stem), 2× frequency, spaced 80px apart.',
      'BUSHES: enlarged with structured foliage (main body + top + highlights), 128px spacing for clean layout.',
      'SCROLL SPEED SLOWED: 36→24 px/sec with 800ms ramp-up for smoother motion perception.',
      'ALL PHASES VERIFIED INTEGER: every element phase (% N) guaranteed non-negative integer — zero sub-pixel jitter between layers.',
      'New 22-unit test suite (terrain-canvas.test.tsx) covering canvas rendering, element proportions, anti-tearing scroll lock, phase consistency, and initial load stability.',
    ],
  },
  {
    version: '3.2.0',
    date: '2026-06-20',
    title: 'Idle processing overhaul — Vercel serverless, XP curve fix, stat points fix',
    changes: [
      'Idle processing moved from GitHub Actions to Vercel serverless function (api/idle-processor.ts) — cold start < 1s instead of 30s.',
      'On-demand idle processing: client POSTs to /api/idle-processor?character_id=XX on reconnect for instant gains (no more cron wait).',
      '1-minute cron fallback via cron-job.org (/api/idle-processor without character_id) to catch bots and network failures.',
      'XP curve corrected: server now uses 100 × level^1.6 (power curve) matching the client — no more XP bar stuck at 0 after reconnect.',
      'Stat points double-counting fixed: gainXp no longer adds stat points (only the caller does, once per level).',
      'XP/min now always visible in the stats panel with next-level ETA (⬆ Xm Ys), efficiency multiplier (⚡ X.xx), and power ratio (🎯 X.xx).',
      'Efficiency recalculates on any character change (level, stats, equipment) — XP/min reflects upgrades instantly.',
      'Logout bug fixed: unmount no longer syncs watermarks (which re-activated the character via setCharacter).',
      'Visibility handler improved: only syncs to server in background (no local state updates to avoid offline mode).',
      'Unmount preserves lastActive: switching characters no longer loses idle time.',
      '531 tests passing, build clean (tsc + vite).',
    ],
  },
  {
    version: '3.1.0',
    date: '2026-06-18',
    title: 'Stat caps removed — limitless character progression',
    changes: [
      'Stat caps removed entirely: no more 15-point limit on individual stats — allocate freely without restriction.',
      'DB CHECK constraints dropped: characters_strength/vitality/dexterity/luck/intelligence/focus_check removed from Supabase schema.',
      'applyStatPoint no longer refuses allocation — any stat can be improved as long as you have points.',
      'Character generation updated: weighted random allocation without artificial caps for more natural archetype variance.',
      '9-6-0 → 9 tests updated/removed across stat-allocation-flow, stat-utils, character, and gameRules test suites.',
    ],
  },
  {
    version: '3.0.0',
    date: '2026-06-17',
    title: 'PvE Monster Battles — fight 3 8-bit monsters with separate energy pool',
    changes: [
      'PvE mode toggle in Arena (👹 PVE) with 3 pixel-art monsters: Goblin (wind), Ogre (earth), Wraith (dark).',
      'Separate PvE energy pool: 5 monster fights/day (on top of 5 PvP fights = 10 total).',
      'PixelMonster component renders 16×16 SVG monsters with crisp-edges pixel art.',
      'Monsters scale to player level with stat growth rates — no gear, raw stats only.',
      'Weapon affinity applies in PvE (+15% if element super-effective vs monster).',
      'PvE XP reward: 80% of PvP XP (easier matchmaking, slightly lower reward).',
      'Monster speciality displayed in VS screen (Wind Cutter / Boulder / Shadow Strike).',
      'Bot engine updated: each bot does 5 PvE fights daily (mirrors player behavior).',
      'Daily reset engine resets pve_fights_left to 5 every day.',
      'Database migrations: equipped_items JSONB column, pve_fights_left INTEGER column.',
      'QA tester supports --pve flag to toggle PvE mode during automated runs.',
      '32 new tests: monster data integrity, monster generation/scaling, PvE combat, arena UI integration.',
      '431 tests passing across 49 test files.',
    ],
  },
  {
    version: '2.7.0',
    date: '2026-06-17',
    title: 'Stat cap enforcement, DB error handling & bot engine fixes',
    archived: true,
    changes: [
      'Stat caps aligned with DB CHECK constraints (MIN_VALUE=5, MAX_VALUE=15) — prevents silent DB rejections on level-up. (Removed in v3.1.0)',
      'PostgREST error handling added to all stat/equip/fight DB writes — errors are now thrown instead of silently swallowed.',
      'Bot engine fixed: equipped_items column migration added (was missing from Supabase schema).',
      'Level-up overlay no longer auto-shows on reconnect for unallocated stat points.',
      'Lootbox rarity redistribution: low-level epic items added, legendary weight increased (0.002 → 0.008).',
      'Combat win rate rebalanced from 80% to 55-60% for healthier progression.',
      'XP loss increased from 45 to 55 for better loss retention.',
      'New test coverage: stat cap enforcement, equipment HP bonuses, item data integrity (slot/rarity/ID uniqueness), legendary level minimums.',
      '399 tests passing across 45 test files.',
    ],
  },
  {
    version: '2.6.0',
    date: '2026-06-13',
    title: 'Equipment Loadouts & Weapon Affinity System',
    archived: true,
    changes: [
      '3-slot equipment loadouts (weapon/armor/accessory): manual equip/unequip from inventory.',
      '6 weapon elements (fire/water/wind/earth/light/dark) with affinity system — super-effective vs bot archetypes (+15% damage).',
      '6 bot archetypes (bruiser/tank/rogue/mage/lucky/zen) with element weakness mapping.',
      'All 15 items now have elemental affinity assigned thematically (Ember Blade→fire, Voidreaper→dark, etc.).',
      'Backward compatible: old characters without equippedItems auto-equip best items on first load.',
      'Arena inventory modal redesigned: loadout section at top + grouped item grids by slot type (Weapons/Armor/Accessories).',
      'Element badges (AffinityBadge component) shown on equipped items and inventory items.',
      'Combat logs show "(super effective!)" when weapon element counters opponent archetype.',
      'Bot engine updated: auto_mode=true, auto-equips best items after lootbox and on init.',
      'Lootbox base weight fixed: common adjusted from 0.50 to 0.478 so all weights sum to 1.0 (was 1.022).',
      '353 tests passing across 43 test files.',
    ],
  },
  {
    version: '2.5.0',
    date: '2026-06-06',
    title: 'Pro sound engine, auto mode fix & codebase cleanup',
    archived: true,
    changes: [
      'Complete sound engine redesign: master gain bus with dynamics compressor, convolution reverb, pitch variation.',
      'All combat sounds redesigned (hit, crit, magic, miss, counter) with distinct identities — no more samey thuds.',
      'All UI sounds (VS splash, scan, levelup, lootbox, loot, create) with unique melodic arpeggios — each event has its own tune.',
      'Victory fanfare and defeat descent with drone bass for dramatic impact.',
      'Click sound as mobile-style UI sound with capture-phase support — clicks register on every button.',
      'Casino-style scan tick sounds during matchmaking opponent scan.',
      'Sound ON/OFF toggle in Arena settings popup — persists to localStorage.',
      'Auto mode fix: Fight button now disabled when auto mode is on (shows "AUTO MODE" label) — prevents manual fights overwriting bot engine progress.',
      'Alpha DB reset button restored in Rankings page for testing.',
      'Dead code removal: PwaInstallPrompt, usePwaInstall, .deploy folder, orphaned SCSS files.',
      'NotFound route wired in App.tsx with proper lazy loading.',
      'Duplicate persistence code removed from GameContext.tsx — single source of truth.',
      'CharacterCreation.tsx cleanup: French comments removed, console.log stripped, proper error typing.',
      'PixelCharacter.tsx type safety fix: @ts-expect-error resolved.',
      'CombatView tests fixed for VS phase timing (new intro→vs→combat→result flow).',
      '266 tests passing across 39 test files.',
    ],
  },
  {
    version: '2.4.0',
    date: '2026-06-03',
    title: 'Lootbox fix, auto stat allocation & QoL improvements',
    archived: true,
    changes: [
      'Lootbox probability fix: mid-game epic rate restored (was 5%, now 8-10%) — rare/epic deficit due to weight calculation inconsistencies resolved.',
      'Combat-weight bias in auto stat allocation: VIT gets 40% bias when below stat average for balanced HP growth.',
      'Level-up overlay no longer auto-closes: stays open until you click LATER or APPLY.',
      'Level-up overlay no longer blocks FIGHT button in auto-mode with instant auto-allocate.',
      'Stat points per level increased: 1 → 2 for faster progression.',
      'Stat spread increased via 5-15 range CHECK constraint (was 6-14) for more distinctive character builds.',
      'Archetype-biased initial stat allocation (weighted random) — fighters feel more specialised.',
      'Daily lootbox streak system with escalating rewards — consecutive claims increase rare/epic odds.',
      'HP gain shown in level-up overlay for immediate feedback.',
      'Character creation retry mechanism: auto-retries on navigation failure.',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-05-25',
    title: 'Stats tooltips, XP alignment & code cleanup',
    archived: true,
    changes: [
      'Stat tooltips: detailed descriptions for all 6 stats (STR/VIT/DEX/LUK/INT/FOC) with retro pixel tooltip component on hover.',
      'STAT_DESCRIPTIONS lookup table in statUtils.ts with short and long descriptions for each stat.',
      'Tooltips integrated in Arena compact stats, CharacterCreation stat cards, and LevelUpOverlay.',
      'Pending fight XP values aligned with GAME_RULES.COMBAT: XP_WIN=100, XP_LOSS=25 (was hardcoded 50/20).',
      'calculatePendingFightXp moved from GameContext to persistenceUtils for consistency.',
      'QA bot XP regex improved: targets "+N XP" format for more reliable stat capture.',
      'Removed orphaned duplicate SCSS file _arena-level-up.scss.',
      'Tech-lead workflow YAML indentation fixed for reliable parsing.',
      'Custom pixel tooltip component (_tooltip.scss) with retro border, arrow, multi-line & touch-device support.',
      '256 tests passing across 41 test files.',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-05-25',
    title: 'Bot-engine rebalance, QA enrichment & codebase cleanup',
    archived: true,
    changes: [
      'HP tracking now captures max HP growth (character progression) instead of current HP — game restores HP after every fight.',
      'Lootbox rarity captured in QA stats (.lootbox-result-rarity + .lootbox-stat-value).',
      'Bot-engine: skipped bots with 0 fights left AND no lootbox AND no daily reset — no wasted DB queries.',
      'Bot protection rebalanced: protect only ~10 level-1 bots (opponent pool) instead of ~40 — 30+ bots fight and level up each run.',
      'Newly spawned bots (reserve + growth) are exempt from protection — they fight immediately to provide active opponents.',
      'New config MIN_LVL1_PROTECTED=5 ensures enough opponents for 1 new player even at minimum population.',
      'selectProtectedLevelOneBotIds extracted to botBehaviorUtils.ts with proper BotCharacter type (Character + firestoreId + battleCount).',
      'QA stats analyzer script (scripts/analyze-qa-stats.ts) with HP growth, loot rarity distribution, multi-window trends, min/max/median durations.',
      'Stats reset: corrupted data from level-up overlay bug removed — fresh start.',
      'Tech-lead workflow updated with structured 6-section analysis (HP, rarities, trends, stats).',
      'Removed dead code: scripts/bot-data.ts (unused BOT_LEVEL_TARGETS).',
      '256 tests passing (was 242), 14 new unit tests for protection logic with exemptFromProtection.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-05-25',
    title: 'AI-driven fixes, QA automation & flag unification',
    archived: true,
    changes: [
      'Level-up overlay properly handled by QA bot (stat allocation + retry before FIGHT click).',
      '$isBot$ and $autoMode$ flags unified: toggling auto mode now also sets $isBot$, bot engine uses single $is_bot = true$ query.',
      'QA bot fight timeout raised to 45s, CombatView $handleFinish$ now awaits $onComplete$ before closing.',
      'QA bot W/L stats capture fixed with combined regex and debug screenshot before reading.',
      'Level-up overlay dismissed at start of runFightSequence for reused characters with pending stat points.',
      'New test coverage for $setAutoMode$ sync, unified flag mapping, and Supabase failover scenarios.',
      '242 tests passing across 41 test files.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-05-24',
    title: 'Autonomous AI development',
    archived: true,
    changes: [
      'AI now fully drives Bitbrawler development — coding, testing, reviewing, and deploying.',
      'QA E2E testing with Playwright: automated fights, lootbox rolls, and screenshot capture.',
      'GitHub Actions CI/CD: daily reset, bot activity, QA tester, tech lead, and opencode agent workflows.',
      'External cron scheduling via cron-job.org for reliable QA tester and bot activity triggers.',
      'Vite build with chunked bundles and Vercel deployment.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-05-24',
    title: 'Supabase migration & infrastructure',
    changes: [
      'Firebase Firestore replaced with Supabase (PostgreSQL).',
      'Bot engine and daily reset scripts migrated, offline snapshot fallback preserved.',
    ],
    archived: true,
  },
  {
    version: '0.9.0',
    date: '2026-05-17',
    title: 'Combat balance & XP progression',
    changes: [
      'Focus stat rebalanced, crit cap raised (30%), XP scaling improved.',
    ],
    archived: true,
  },
  {
    version: '0.8.0',
    date: '2026-02-15',
    title: 'Combat activity & lootbox tuning',
    changes: [
      'Bots use organic pacing, settings show incoming combat logs.',
    ],
    archived: true,
  },
  {
    version: '0.7.0',
    date: '2026-02-15',
    title: 'Daily reset reliability',
    changes: [
      'Reset window 23:00-01:00 Paris time, deduped scheduled runs.',
    ],
    archived: true,
  },
  {
    version: '0.6.0',
    date: '2026-02-14',
    title: 'Bot progression & fairness',
    changes: [
      'Minimum level 1 bots enforced, same-level opponent pools.',
    ],
    archived: true,
  },
  {
    version: '0.5.0',
    date: '2026-02-11',
    title: 'Arena UX refresh',
    changes: [
      'Settings modal, combat logs, read-only rankings.',
    ],
    archived: true,
  },
];
