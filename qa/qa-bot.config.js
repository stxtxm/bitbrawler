export default {
  baseUrl: process.env.QA_BASE_URL || 'https://bitbrawler.pages.dev',
  // 1 combat par run : la partie n'accorde que COMBAT.MAX_DAILY_FIGHTS (5) par
  // jour, et le premier run de la journée les consommait tous — les 2-3 runs
  // suivants cliquaient dans le vide (`fights: []`, motif `no_start`). Un
  // combat par run répartit l'allocation sur la journée : chaque run QA
  // rapporte désormais de vraies données au tech-lead.
  // Le mode reste PvP : le boss PvE est verrouillé sous le niveau 30, donc un
  // combat unique tenté en PvE serait perdu en repli. L'observation idle PvE
  // (idleObserveMs) continue de couvrir ce pan-là.
  fightsPerRun: parseInt(process.env.QA_FIGHTS_PER_RUN || '1', 10),
  pveCount: 2,
  /** Fraction of fights that should be PvE (e.g. 0.33 = every 3rd fight). Set env QA_PVE_RATIO. */
  pveRatio: parseFloat(process.env.QA_PVE_RATIO || '0.33'),
  /** If true, all fights are PvE. Set env QA_PVE_ONLY=true. */
  pveOnly: process.env.QA_PVE_ONLY === 'true',
  fightTimeout: parseInt(process.env.QA_FIGHT_TIMEOUT || '90000', 10),
  /** Idle PvE observation duration in ms. Set env QA_IDLE_OBSERVATION_MS. */
  idleObservationMs: parseInt(process.env.QA_IDLE_OBSERVATION_MS || '20000', 10),
  /** Global run time budget in ms (workflow timeout is 10 min). Set env QA_TIME_BUDGET_MS. */
  timeBudgetMs: parseInt(process.env.QA_TIME_BUDGET_MS || '480000', 10),
  screenshotsDir: './screenshots',
  statsFile: './stats.json',
  stateFile: './state.json',
  timeZone: process.env.QA_TIME_ZONE || 'Europe/Paris',
  headless: process.env.QA_HEADLESS !== 'false',
  slowMo: parseInt(process.env.QA_SLOW_MO || '0', 10),
  /** Level at which PvP mode becomes available */
  pvpUnlockLevel: 1,
  /** Level at which all Forge tabs (Salvage + Fusion + Upgrade) are unlocked */
  forgeUnlockLevel: 6,
  /** Level at which Shop becomes available */
  shopUnlockLevel: 5,
  /** Persistent QA character (#731): reuse a dedicated character across runs so
   *  equipment, streak, essence, shop purchases and mid-game levels accumulate
   *  (longitudinal data). Set env QA_PERSISTENT_CHARACTER=false to disable. */
  persistentCharacter: process.env.QA_PERSISTENT_CHARACTER !== 'false',
  /** Fixed name of the persistent QA character (created once, reused forever). */
  persistentCharacterName: process.env.QA_PERSISTENT_CHARACTER_NAME || 'QA-PERSIST',
  /** Day of week (0=Sunday..6=Saturday) for the weekly fresh-character run used
   *  to calibrate the first-session experience (#473). Default 1 = Monday. */
  freshCharacterDay: parseInt(process.env.QA_FRESH_CHARACTER_DAY || '1', 10),
  /** Recreate the persistent character once it reaches this level (controlled
   *  reset, #731). Must stay above the LVL 30 boss unlock, otherwise the
   *  generation is reset exactly when the boss becomes fightable and boss
   *  metrics freeze forever (#1323). */
  persistentCharacterMaxLevel: parseInt(process.env.QA_PERSISTENT_MAX_LEVEL || '36', 10),
  /** Recreate the persistent character once it is older than this many days
   *  (controlled reset by age, #731). 0 disables the age-based reset. */
  persistentCharacterMaxAgeDays: parseInt(process.env.QA_PERSISTENT_MAX_AGE_DAYS || '30', 10),
  /** Cohortes QA v3 / QA-COHORT-V2 (#1230, #1450, #1469). Le harnais ne mesurait
   *  qu'un profil — le persistant, qui thésaurise, achetait donc mécaniquement et
   *  saturait le taux d'achat. Chaque cohorte cappe la dépense d'une offre à
   *  son budget ; la métrique redevient sensible au prix.
   *
   *  Contrat QA-COHORT-V2 : le profil de dépense est dérivé du `fleet_member`
   *  quand il est présent (les bandes de flotte sont la source de vérité des
   *  brackets). Les bornes `minLevel`/`maxLevel` sont alignées sur `fleet` et
   *  ne servent que de fallback pour les runs historiques sans `fleet_member`.
   *  Les gaps 6-14 et 26-29 n'ont pas de profil de dépense dédié : ils restent
   *  `unsegmented` en analyse, ce qui évite de contaminer QA-MID/QA-END.
   *
   *  `QA_COHORT` force un profil pour un run ciblé. Chaque budget reste
   *  INFÉRIEUR au prix de l'offre la plus chère (88 💎) : au-dessus, le plafond
   *  ne mord jamais et le taux d'achat ne mesure plus le prix (#1308/#1310).
   *  Les trois budgets sont distincts pour croiser des paliers de prix
   *  SHOP_OFFERS différents par cohorte. */
  cohorts: [
    { name: 'QA-FRESH', minLevel: 1, maxLevel: 5, essenceBudget: 50 },
    { name: 'QA-MID', minLevel: 15, maxLevel: 25, essenceBudget: 40 },
    { name: 'QA-END', minLevel: 30, essenceBudget: 60 },
  ],
  /** Cohorte forcée (QA-FRESH | QA-MID | QA-END) — QA_COHORT env. */
  cohort: process.env.QA_COHORT || null,
  /** QA Combat Fleet (#1387 Phase 1): 3 persistent QA characters — one per
   *  level bracket (early game / mid game / end game). The bot rotates between
   *  them (oldest `last_run` first) so each bracket yields reliable signals and
   *  the daily fight quota (COMBAT.MAX_DAILY_FIGHTS) is spent per character
   *  instead of by the single active fighter. Set QA_FLEET=false to disable. */
  fleet: process.env.QA_FLEET === 'false' ? [] : [
    { name: 'QA-FRESH', minLevel: 1, maxLevel: 5 },
    { name: 'QA-MID', minLevel: 15, maxLevel: 25 },
    { name: 'QA-END', minLevel: 30, maxLevel: 99 },
  ],
  abortOnInfraError: process.env.QA_ABORT_ON_INFRA_ERROR !== 'false',
  fallbackToFreshCharacterOnBootstrapFailure: process.env.QA_FALLBACK_FRESH_ON_BOOTSTRAP_FAILURE !== 'false',
}
