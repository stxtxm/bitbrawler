export declare const PERSISTENT_RESET_LEVEL_HEADROOM: number

export declare const BOSS_DATA_STALE_DAYS: number

export declare interface BossDataFreshness {
  boss_last_fight_at: string | null
  boss_data_stale: boolean
}

export declare function computeBossDataFreshness(
  dates: Array<string | null | undefined> | null | undefined,
  now?: Date,
  staleDays?: number,
): BossDataFreshness

export declare function buildBossDataStaleIssue(
  freshness: BossDataFreshness | null | undefined,
  now?: Date,
): string | null

export type QaCharacterType = 'fresh' | 'persistent'

export declare const QA_CHARACTER_TYPE_FRESH: 'fresh'
export declare const QA_CHARACTER_TYPE_PERSISTENT: 'persistent'

export declare interface QaStateLike {
  run?: string | null
  character?: string | null
  character_type?: QaCharacterType | string | null
  exhausted?: boolean
  pvp_since_last_pve?: number | null
  persistent_generation?: number | null
  generation?: number | null
  persistent_created_at?: string | null
  created_at?: string | null
  persistent_reset_ready?: boolean | null
  level?: number | null
  needs_reseed?: boolean | null
  band_violation?: QaFleetBandViolation | null
  last_abort_reason?: string | null
}

export declare function resolveReusableDailyCharacter(
  state: QaStateLike | null | undefined,
  runKey: string,
): string | null

export declare function shouldReplaceExhaustedCharacter(
  characterType: string | null | undefined,
): boolean

export declare interface QaFleetMember {
  name: string
  minLevel?: number
  maxLevel?: number
}

export declare interface QaFleetStateMember {
  last_run?: string | null
  created_at?: string | null
  level?: number | null
  needs_reseed?: boolean | null
  band_violation?: QaFleetBandViolation | null
  last_abort_reason?: string | null
  persistent_reset_ready?: boolean | null
}

export declare interface QaFleetState {
  fleet?: Record<string, QaFleetStateMember | null | undefined> | null
}

export declare interface QaFleetBandViolation {
  member: string
  level: number | null
  minLevel: number | null
  maxLevel: number | null
}

export declare interface QaFleetSelection {
  member: QaFleetMember | null
  bandViolation: QaFleetBandViolation | null
}

export declare function isFleetMemberInBand(
  level: number | null | undefined,
  member: QaFleetMember | null | undefined,
): boolean | null

export declare function resolveFleetBandViolation(
  member: QaFleetMember | null | undefined,
  level: number | null | undefined,
): QaFleetBandViolation | null

export declare interface QaRunBandRecord {
  fleet_member?: string | null
  initial_level?: number | null
  fleet_band_violation?: QaFleetBandViolation | null
  cohort?: { name: string; essence_budget: number | null } | null
}

export declare function resolveFleetRunBandViolation(
  run: QaRunBandRecord | null | undefined,
  fleet?: readonly QaFleetMember[] | null,
): QaFleetBandViolation | null

export declare function resolveRunCohortName(
  run: QaRunBandRecord | null | undefined,
  fleet?: readonly QaFleetMember[] | null,
): string

export declare function resolveRunCohort(
  run: QaRunBandRecord | null | undefined,
  fleet?: readonly QaFleetMember[] | null,
): { name: string; essence_budget: number | null } | null

export declare const FLEET_REHAB_STALE_MS: number

/** QA Combat Fleet (#1405, #1757) : rotation par plus ancien `last_run`, bande en départage ; un membre hors bande inactif depuis plus de FLEET_REHAB_STALE_MS rejoint le pool. */
export declare function selectFleetMember(
  state: QaFleetState | null | undefined,
  fleet: readonly QaFleetMember[] | null | undefined,
  now?: Date,
): QaFleetSelection

/** Shape of a run record as needed by the Phase 2 helpers (#1387). */
export declare interface QaRunRecordShape {
  errors?: unknown[] | null
  fights?: Array<{ result?: string; xp?: number | null }> | null
  character?: string | null
  initial_level?: number | null
  final_stats?: { level: number | null } | null
}

/** QA Data Quality Phase 2.2 (#1387) : a run "fails" when it recorded errors or produced no combat data. */
export declare function isQaRunFailed(runRecord: QaRunRecordShape | null | undefined): boolean

/** QA Data Quality Phase 2.1 (#1387) : classify the crash patterns recorded on a run record. */
export declare function classifyQaRunErrors(runRecord: QaRunRecordShape | null | undefined): string[]

/** QA Data Quality Phase 2.3 (#1387) : validate run completeness (fights + character + initial_level + final_stats.level). */
export declare function isRunDataComplete(runRecord: QaRunRecordShape | null | undefined): boolean

export declare const QA_FLEET_RESEED_GRACE_HOURS: number
export declare const QA_FLEET_RESEED_GRACE_MS: number

export declare function persistentNameForGeneration(baseName: string, generation: number): string

export declare interface PersistentCharacterResolution {
  name: string
  generation: number
  createdAt: string | null
  reset: boolean
  bootstrapLevel: number | null
}

export declare function resolvePersistentCharacter(
  state: QaStateLike | null | undefined,
  now: Date,
  baseName?: string,
  minLevel?: number | null,
  maxLevel?: number | null,
): PersistentCharacterResolution

export declare function shouldForcePersistentReset(
  currentLevel: number | null | undefined,
  maxLevel?: number,
  headroom?: number,
): boolean

/** Miroir de GAME_RULES.COMBAT.MAX_DAILY_FIGHTS (#2044). */
export declare const MAX_DAILY_FIGHTS: number

/** Budget de combats d'un run : quota quotidien complet quand le membre est sous sa bande (#2044). */
export declare function resolveFightBudget(
  fightsPerRun: number | null | undefined,
  underBand: boolean,
  maxDailyFights?: number,
): number

export declare function parseLevelFromText(text: string): number | null

export declare function parseAscensionLevel(raw: string | number | null | undefined): number | null

export declare const XP_BASE: number
export declare const XP_EXPONENT: number
export declare const XP_MAX_LEVEL: number

export declare interface ProgressionCurve {
  level: number
  total_xp: number
  xp_for_next: number
  percent: number
}

export declare function getXpRequiredForNextLevel(level: number): number
export declare function getTotalXpForLevel(level: number): number
export declare function parseProgressionCurve(
  xpText: string | null | undefined,
  level: number | null | undefined,
): ProgressionCurve | null

export declare const TRAINING_OPPONENT_NAME: string

export declare function isTrainingOpponentName(name: unknown): boolean

export declare const BOSS_REMAINS_LABEL: string

export declare function parseResultXpPopup(text: string | null | undefined): number | null

export declare const COMBAT_SPEED_STORAGE_KEY: string
export declare const COMBAT_SPEED_OPTIONS: readonly [1, 2, 4]
export declare const COMBAT_SPEED_TOGGLE_SELECTOR: string
export declare const COMBAT_SPEED_SETTINGS_SELECTOR: string

export declare function isCombatSpeed(value: unknown): value is 1 | 2 | 4
export declare function parseCombatSpeed(value: unknown): 1 | 2 | 4 | null
export declare function parseCombatSpeedText(text: string): 1 | 2 | 4 | null
export declare function getCombatSpeedFromStorageRaw(raw: string | null): 1 | 2 | 4
export declare function nextCombatSpeed(current: number): 1 | 2 | 4

export declare const SITE_DOWN_ERROR_PREFIX: string
export declare function isSiteDownStatus(status: unknown): boolean
export declare function looksLikeErrorPage(bodyText: string): boolean
export declare function hasGameContent(bodyText: string): boolean
export declare function buildSiteDownMessage(status: number, url: string): string
export declare function buildSiteDownBodyMessage(url: string): string
export declare function throwIfSiteDownResponse(
  response: { status: () => number } | { status: number } | null | undefined,
  url: string,
): void
export declare function throwIfErrorPageBody(
  bodyText: string,
  url: string,
  hasGameSelector?: boolean,
): void
export declare function classifyRunError(message: string): 'site_down' | 'flaky_locator' | 'other'

export declare interface FightTypeDecision {
  type: 'pvp' | 'pve'
  pvpSinceLastPve: number
}

export declare function determineNextFightType(
  pvpSinceLastPve: number,
  pveRatio: number,
  pveOnly: boolean,
  characterLevel?: number | null,
  pvpUnlockLevel?: number,
): FightTypeDecision

export declare interface FightTypeDecisionInput {
  forcedPvp: boolean
  pvpSinceLastPve: number
  pveRatio: number
  pveOnly: boolean
  characterLevel?: number | null
  pvpUnlockLevel?: number
}

export declare function decideFightTypeForIndex(input: FightTypeDecisionInput): FightTypeDecision

export declare function resolveRunPvpSinceLastPve(
  state: QaStateLike | null | undefined,
  runKey: string,
): number

export declare const AUTO_MODE_ARENA_LABEL: string

export declare function isAutoModeArenaStatus(
  status: Pick<ArenaStatusInput, 'fightButtonLabel'> | null | undefined,
): boolean

export declare type ArenaSkipReason = 'auto_mode' | 'no_energy' | 'exhausted' | 'not_attackable'

export declare function classifyArenaSkipReason(input?: {
  fightsAvailable?: number | null
  fightButtonLabel?: string | null
}): ArenaSkipReason

export declare const FIGHT_START_GRACE_MS: number

export declare interface ArenaStatusInput {
  fightButtonVisible?: boolean
  fightButtonEnabled?: boolean
  fightButtonLabel?: string | null
  isPveLocked?: boolean
  isResting?: boolean
  isSearching?: boolean
  isResolving?: boolean
  bodyText?: string | null
  bossLockedLevel?: number | null
  fightsAvailable?: number | null
}

export declare function isAttackableArenaStatus(status: ArenaStatusInput | null | undefined): boolean

export declare function shouldFallbackToPvpAfterPveCta(input?: {
  isPve?: boolean
  arenaStatus?: ArenaStatusInput | null
}): boolean

export declare function didFightStart(status: ArenaStatusInput | null | undefined): boolean

export declare function shouldSkipForEnergy(fightsAvailable: number | null | undefined): boolean

export declare function capFightAttempts(fightsPerRun: number, fightsAvailable: number | null | undefined): number

export declare interface SkippedFightEntry {
  index?: number
  reason?: string | null
}

export declare function aggregateSkipReasons(
  skippedFights: SkippedFightEntry[] | null | undefined,
): Record<string, number>

export declare function formatSkipSummary(summary: Record<string, number> | null | undefined): string

export declare interface QaCohort {
  /** Nom du profil persistant (`QA-FRESH`, `QA-MID`, `QA-END`). */
  name: string
  /** Niveau minimum du personnage pour ce profil. */
  minLevel?: number
  /** Niveau maximum (absent = pas de plafond). */
  maxLevel?: number
  /** Dépense maximale (💎) pour une seule offre shop (#1230). */
  essenceBudget: number
}

export declare const QA_COHORT_CONTRACT_VERSION: 'QA-COHORT-V2'
export declare const QA_COHORT_CONTRACT_DATE: '2026-12-03'

/**
 * Résout la cohorte shop QA.
 * Priorité: `explicitName` (QA_COHORT) > `fleetMember` seulement si `level` est dans sa bande > fallback level-based.
 * Un `fleetMember` connu mais hors bande rend le run `unsegmented` (aucune bascule vers une autre cohorte).
 */
export declare function resolveShopCohort(
  cohorts: QaCohort[] | null | undefined,
  level: number | null | undefined,
  explicitName?: string | null,
  fleetMember?: string | null,
): QaCohort | null

export declare function isPurchaseWithinBudget(price: number | null | undefined, budget: number | null | undefined): boolean

export declare const OVERLAY_DISMISS_NONE: 'none'
export declare const OVERLAY_DISMISS_RETURN_RITUAL: 'return-ritual'
export declare const OVERLAY_DISMISS_INVENTORY: 'inventory'
export declare const OVERLAY_DISMISS_COMBAT: 'combat'

export declare type OverlayDismissTarget =
  | 'none'
  | 'return-ritual'
  | 'inventory'
  | 'combat'

export declare interface VisibleOverlays {
  returnRitual?: boolean
  inventory?: boolean
  combat?: boolean
}

/** Priorité de fermeture des overlays bloquants : return-ritual > inventory > combat (#1852). */
export declare function resolveOverlayDismissTarget(
  visible?: VisibleOverlays | null,
): OverlayDismissTarget

export declare const RETRO_MODAL_DISMISS_NONE: 'none'
export declare const RETRO_MODAL_DISMISS_PRIMARY_BUTTON: 'primary-button'
export declare const RETRO_MODAL_DISMISS_BACKDROP: 'backdrop'

export declare type RetroModalDismissAction =
  | 'none'
  | 'primary-button'
  | 'backdrop'

/** Après Escape, choisit entre bouton primaire et backdrop pour une .retro-modal-overlay encore visible (#1852). */
export declare function resolveRetroModalDismissAction(input?: {
  overlayVisible?: boolean
  primaryButtonVisible?: boolean
} | null): RetroModalDismissAction

export declare function resolveBlockedAtPrice(
  offers: Array<{ price: number | null | undefined; affordable?: boolean | null }> | null | undefined,
  budget: number | null | undefined,
): number | null

/**
 * Sélectionne l'index d'offre à tenter dans le shop QA avec une rotation
 * déterministe qui garantit que chaque price point abordable-dans-le-budget
 * est tenté au moins une fois par cycle.
 * 
 * @param offers - Tableau d'offres avec propriété `affordable`
 * @param budget - Budget de la cohorte
 * @param day - Numéro du jour (0-based)
 * @param cohortIndex - Index de la cohorte
 * @returns Index de l'offre à tenter, ou null si aucune offre éligible
 */
export declare function pickShopAttemptIndex(
  offers: Array<{ affordable: boolean; price: number } | null | undefined>,
  budget: number,
  day: number,
  cohortIndex: number,
): number | null
