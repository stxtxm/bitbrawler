import config from '../../qa/qa-bot.config.js'

export const PERSISTENT_RESET_LEVEL_HEADROOM = 2

export const BOSS_DATA_STALE_DAYS = 14

const DAY_MS = 24 * 60 * 60 * 1000

const HOUR_MS = 60 * 60 * 1000

const graceHours = Number(process.env.QA_FLEET_RESEED_GRACE_HOURS)

export const QA_FLEET_RESEED_GRACE_HOURS = Number.isFinite(graceHours) && graceHours >= 0 ? graceHours : 6

export const QA_FLEET_RESEED_GRACE_MS = QA_FLEET_RESEED_GRACE_HOURS * HOUR_MS

export const FLEET_REHAB_STALE_MS = DAY_MS

export function computeBossDataFreshness(dates, now = new Date(), staleDays = BOSS_DATA_STALE_DAYS) {
  const timestamps = (Array.isArray(dates) ? dates : [])
    .map(date => (typeof date === 'string' ? Date.parse(date) : Number.NaN))
    .filter(timestamp => Number.isFinite(timestamp))
  if (timestamps.length === 0) {
    return { boss_last_fight_at: null, boss_data_stale: false }
  }
  const lastTimestamp = Math.max(...timestamps)
  return {
    boss_last_fight_at: new Date(lastTimestamp).toISOString(),
    boss_data_stale: now.getTime() - lastTimestamp > staleDays * DAY_MS,
  }
}

export function buildBossDataStaleIssue(freshness, now = new Date()) {
  if (!freshness || freshness.boss_data_stale !== true) return null
  if (typeof freshness.boss_last_fight_at !== 'string') return null
  const ageDays = Math.max(
    0,
    Math.floor((now.getTime() - Date.parse(freshness.boss_last_fight_at)) / DAY_MS),
  )
  return `Boss metrics frozen since ${freshness.boss_last_fight_at.slice(0, 10)} (${ageDays} days) — do not use for balance`
}

export const QA_CHARACTER_TYPE_FRESH = 'fresh'
export const QA_CHARACTER_TYPE_PERSISTENT = 'persistent'

export function resolveReusableDailyCharacter(state, runKey) {
  if (!state || typeof state !== 'object') return null
  if (state.run !== runKey) return null
  if (state.character_type !== QA_CHARACTER_TYPE_FRESH) return null
  if (typeof state.character !== 'string' || state.character.length === 0) return null
  return state.character
}

export function shouldReplaceExhaustedCharacter(characterType) {
  return (
    characterType !== QA_CHARACTER_TYPE_FRESH
    && characterType !== QA_CHARACTER_TYPE_PERSISTENT
  )
}

/**
 * QA Data Quality Phase 2.2 (#1387): a run "fails" when it recorded errors or
 * produced no combat data — the fleet retry uses this to launch a fresh
 * character on the next run of the member.
 */
function fleetLastRunInfo(value) {
  if (typeof value !== 'string' || value.length === 0) {
    return { missing: true, timestamp: Number.NaN }
  }
  const timestamp = Date.parse(value)
  if (Number.isFinite(timestamp)) return { missing: false, timestamp }
  return { missing: true, timestamp: Number.NaN }
}

function compareFleetLastRun(a, b) {
  const infoA = fleetLastRunInfo(a)
  const infoB = fleetLastRunInfo(b)
  if (infoA.missing || infoB.missing) {
    if (infoA.missing && infoB.missing) return 0
    return infoA.missing ? -1 : 1
  }
  if (infoA.timestamp === infoB.timestamp) return 0
  return infoA.timestamp < infoB.timestamp ? -1 : 1
}

function compareFleetCreatedAt(a, b) {
  const rawA = typeof a === 'string' ? a : ''
  const rawB = typeof b === 'string' ? b : ''
  if (rawA === rawB) return 0
  return rawA < rawB ? -1 : 1
}

export function isFleetMemberInBand(level, member) {
  if (typeof level !== 'number' || !Number.isFinite(level)) return null
  const min = typeof member?.minLevel === 'number' ? member.minLevel : Number.NEGATIVE_INFINITY
  const max = typeof member?.maxLevel === 'number' ? member.maxLevel : Number.POSITIVE_INFINITY
  return level >= min && level <= max
}

export function resolveFleetBandViolation(member, level) {
  if (!member || typeof member.name !== 'string' || member.name.length === 0) return null
  if (isFleetMemberInBand(level, member) !== false) return null
  return {
    member: member.name,
    level: typeof level === 'number' && Number.isFinite(level) ? level : null,
    minLevel: typeof member.minLevel === 'number' ? member.minLevel : null,
    maxLevel: typeof member.maxLevel === 'number' ? member.maxLevel : null,
  }
}

export function resolveFleetRunBandViolation(run, fleet = config.fleet) {
  const memberName = typeof run?.fleet_member === 'string' && run.fleet_member.length > 0
    ? run.fleet_member
    : null
  if (memberName === null) return null
  const member = Array.isArray(fleet) ? fleet.find(entry => entry && entry.name === memberName) : null
  if (!member) return null
  const level = typeof run?.initial_level === 'number' && Number.isFinite(run.initial_level)
    ? run.initial_level
    : null
  if (level !== null) return resolveFleetBandViolation(member, level)
  const recorded = run?.fleet_band_violation
  if (recorded && typeof recorded === 'object' && recorded.member === memberName) {
    return {
      member: memberName,
      level: typeof recorded.level === 'number' && Number.isFinite(recorded.level) ? recorded.level : null,
      minLevel: typeof recorded.minLevel === 'number' ? recorded.minLevel : null,
      maxLevel: typeof recorded.maxLevel === 'number' ? recorded.maxLevel : null,
    }
  }
  return null
}

export function resolveRunCohortName(run, fleet = config.fleet) {
  const name = typeof run?.cohort?.name === 'string' && run.cohort.name.length > 0
    ? run.cohort.name
    : null
  if (name === null) return 'unsegmented'
  return resolveFleetRunBandViolation(run, fleet) === null ? name : 'unsegmented'
}

export function resolveRunCohort(run, fleet = config.fleet) {
  const name = resolveRunCohortName(run, fleet)
  if (name === 'unsegmented') return null
  const budget = typeof run?.cohort?.essence_budget === 'number' && Number.isFinite(run.cohort.essence_budget)
    ? run.cohort.essence_budget
    : null
  return { name, essence_budget: budget }
}

export function selectFleetMember(state, fleet, now = new Date()) {
  if (!Array.isArray(fleet) || fleet.length === 0) {
    return { member: null, bandViolation: null }
  }
  const nowTimestamp = now instanceof Date ? now.getTime() : Date.parse(String(now))
  const candidates = fleet.map((member, index) => {
    const memberState = state?.fleet?.[member?.name] ?? {}
    const level = typeof memberState.level === 'number' && Number.isFinite(memberState.level)
      ? memberState.level
      : null
    const lastRunInfo = fleetLastRunInfo(memberState.last_run)
    return {
      member,
      index,
      lastRun: memberState.last_run,
      createdAt: memberState.created_at,
      level,
      inBand: isFleetMemberInBand(level, member) === true,
      rehabilitated: lastRunInfo.missing
        || (
          Number.isFinite(nowTimestamp)
          && nowTimestamp - lastRunInfo.timestamp > FLEET_REHAB_STALE_MS
        ),
    }
  })
  const eligibleCandidates = candidates.filter(candidate => candidate.inBand || candidate.rehabilitated)
  const pool = eligibleCandidates.length > 0 ? eligibleCandidates : candidates
  pool.sort((a, b) => {
    const lastRunOrder = compareFleetLastRun(a.lastRun, b.lastRun)
    if (lastRunOrder !== 0) return lastRunOrder
    if (a.inBand !== b.inBand) return a.inBand ? -1 : 1
    const createdAtOrder = compareFleetCreatedAt(a.createdAt, b.createdAt)
    if (createdAtOrder !== 0) return createdAtOrder
    return a.index - b.index
  })
  const selected = pool[0]
  const member = selected?.member
  if (!member || typeof member.name !== 'string' || member.name.length === 0) {
    return { member: null, bandViolation: null }
  }
  return { member, bandViolation: resolveFleetBandViolation(member, selected.level) }
}

export function isQaRunFailed(runRecord) {
  if (!runRecord || typeof runRecord !== 'object') return false
  if (Array.isArray(runRecord.errors) && runRecord.errors.length > 0) return true
  return (runRecord.fights?.length ?? 0) === 0
}

/**
 * QA Data Quality Phase 2.1 (#1387): classify the crash patterns recorded on
 * a run record — pure function, unit-tested.
 */
export function classifyQaRunErrors(runRecord) {
  const errors = Array.isArray(runRecord?.errors) ? runRecord.errors : []
  const patterns = new Set()
  for (const err of errors) {
    const text = String(err ?? '').trim()
    if (text.length === 0) continue
    if (/timeout|timed out/i.test(text)) patterns.add('timeout')
    if (/ECONNREFUSED|fetch failed|net::ERR_|ECONNRESET|socket hang up|connection/i.test(text)) patterns.add('connection_error')
    if (/login|authentication|logged out|not logged in/i.test(text)) patterns.add('login_failure')
    if (/playwright|locator|selector|waitFor/i.test(text)) patterns.add('browser_error')
    if (/SITE_DOWN|site down|deployment protection|error page|HTTP 40[0-9]|HTTP 50[0-9]/i.test(text)) patterns.add('site_down')
  }
  if (patterns.size === 0 && errors.length > 0) patterns.add('other')
  return [...patterns].sort()
}

/**
 * QA Data Quality Phase 2.3 (#1387): validate the completeness of a run
 * before its inclusion in the analysis — a run with combat data but a missing
 * initial level or final character stats (parse failure, early abort) would
 * bias balance signals, so it is excluded from the analysis windows.
 */
export function isRunDataComplete(r) {
  if (!r || typeof r !== 'object') return false
  if (!Array.isArray(r.fights) || r.fights.length === 0) return false
  if (typeof r.character !== 'string' || r.character.length === 0) return false
  if (typeof r.initial_level !== 'number' || !Number.isFinite(r.initial_level)) return false
  if (!r.final_stats || typeof r.final_stats.level !== 'number' || !Number.isFinite(r.final_stats.level)) return false
  return true
}

export function persistentNameForGeneration(baseName, generation) {
  if (generation === 0) return baseName
  // Game name limit is 10 chars (CharacterCreation input maxLength=10). The
  // base name is truncated to make room for the "-N" generation suffix.
  const suffix = `-${generation + 1}`
  const maxBaseLen = 10 - suffix.length
  const base = baseName.length <= maxBaseLen ? baseName : baseName.slice(0, maxBaseLen)
  return `${base}${suffix}`
}

// Miroir de GAME_RULES.COMBAT.MAX_DAILY_FIGHTS (src/config/gameRules.ts) : le
// quota de combats quotidiens par personnage que le bot peut consommer.
export const MAX_DAILY_FIGHTS = 5

export function resolveFightBudget(fightsPerRun, underBand, maxDailyFights = MAX_DAILY_FIGHTS) {
  const base = typeof fightsPerRun === 'number' && Number.isFinite(fightsPerRun) && fightsPerRun > 0
    ? Math.floor(fightsPerRun)
    : 1
  if (underBand !== true) return base
  const quota = typeof maxDailyFights === 'number' && Number.isFinite(maxDailyFights) && maxDailyFights > 0
    ? Math.floor(maxDailyFights)
    : base
  return Math.max(base, quota)
}

function resolveBootstrapLevel(minLevel, maxLevel, level, reset, belowBand = false) {
  if (typeof minLevel !== 'number' || !Number.isFinite(minLevel)) return null
  const floor = Math.floor(minLevel)
  if (floor <= 1) return null
  const ceiling = typeof maxLevel === 'number' && Number.isFinite(maxLevel)
    ? Math.max(floor, Math.floor(maxLevel))
    : floor
  const target = Math.min(floor, ceiling)
  const isNewGeneration = reset === true || typeof level !== 'number' || !Number.isFinite(level)
  return isNewGeneration || belowBand ? target : null
}

export function resolvePersistentCharacter(state, now, baseName = config.persistentCharacterName, minLevel = null, maxLevel = null) {
  const generation = state?.persistent_generation ?? state?.generation ?? 0
  const createdAtRaw = state?.persistent_created_at ?? state?.created_at ?? null
  const createdAt = createdAtRaw ? new Date(createdAtRaw) : null
  const ageMs = createdAt !== null ? now.getTime() - createdAt.getTime() : null
  const ageExceeded =
    config.persistentCharacterMaxAgeDays > 0 &&
    ageMs !== null &&
    ageMs > config.persistentCharacterMaxAgeDays * 24 * 60 * 60 * 1000
  const level = typeof state?.level === 'number' && Number.isFinite(state.level) ? state.level : null
  const belowBand = typeof minLevel === 'number' && level !== null && level < minLevel
  const aboveBand = typeof maxLevel === 'number' && level !== null && level > maxLevel
  const graceElapsed = ageMs === null || !Number.isFinite(ageMs) || ageMs > QA_FLEET_RESEED_GRACE_MS
  const bandReset = aboveBand && graceElapsed
  const shouldReset = state?.needs_reseed === true
    || bandReset
    || (!belowBand && (state?.persistent_reset_ready === true || ageExceeded))
  if (!shouldReset) {
    return {
      name: persistentNameForGeneration(baseName, generation),
      generation,
      createdAt: createdAtRaw,
      reset: false,
        bootstrapLevel: resolveBootstrapLevel(minLevel, maxLevel, level, false, belowBand),
      }
  }
  const nextGeneration = generation + 1
  return {
    name: persistentNameForGeneration(baseName, nextGeneration),
    generation: nextGeneration,
    createdAt: null,
    reset: true,
    bootstrapLevel: resolveBootstrapLevel(minLevel, maxLevel, level, true, belowBand),
  }
}

export function shouldForcePersistentReset(
  currentLevel,
  maxLevel = config.persistentCharacterMaxLevel,
  headroom = PERSISTENT_RESET_LEVEL_HEADROOM,
) {
  if (typeof currentLevel !== 'number' || !Number.isFinite(currentLevel)) return false
  return currentLevel >= maxLevel - headroom
}

export function parseLevelFromText(text) {
  const match = text.match(/LVL\s*(\d+)/i)
  return match ? parseInt(match[1]) : null
}

export function parseAscensionLevel(raw) {
  if (raw === null || raw === undefined || raw === '') return null
  const value = typeof raw === 'number' ? raw : parseInt(String(raw), 10)
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) return null
  return value
}

export const XP_BASE = 120
export const XP_EXPONENT = 1.65
export const XP_MAX_LEVEL = 99

export function getXpRequiredForNextLevel(level) {
  if (level >= XP_MAX_LEVEL) return Infinity
  const shifted = Math.max(1, level)
  return Math.floor(XP_BASE * Math.pow(shifted, XP_EXPONENT))
}

export function getTotalXpForLevel(level) {
  if (level <= 1) return 0
  let totalXp = 0
  for (let i = 1; i < level; i++) {
    totalXp += getXpRequiredForNextLevel(i)
  }
  return Math.floor(totalXp)
}

export function parseProgressionCurve(xpText, level) {
  if (typeof level !== 'number' || !Number.isFinite(level)) return null
  const match = String(xpText ?? '').match(/(\d+)\s*\/\s*(\d+)\s*XP/i)
  if (!match) return null
  const currentXp = parseInt(match[1], 10)
  const xpForNext = parseInt(match[2], 10)
  if (!Number.isFinite(currentXp) || !Number.isFinite(xpForNext) || xpForNext <= 0) return null
  const percent = Math.min(100, Math.max(0, (currentXp / xpForNext) * 100))
  return {
    level,
    total_xp: getTotalXpForLevel(level) + currentXp,
    xp_for_next: xpForNext,
    percent: Math.round(percent * 10) / 10,
  }
}

export const BOSS_REMAINS_LABEL = 'BOSS REMAINS'

export function parseResultXpPopup(text) {
  if (typeof text !== 'string') return null
  const trimmed = text.trim()
  if (trimmed.length === 0) return null
  if (trimmed.toUpperCase().includes(BOSS_REMAINS_LABEL)) return null
  const match = trimmed.match(/\+(\d+)\s*XP/i)
  if (!match) return null
  const xp = parseInt(match[1], 10)
  return Number.isFinite(xp) ? xp : null
}

export const TRAINING_OPPONENT_NAME = 'TRAINING BOT'

export function isTrainingOpponentName(name) {
  if (typeof name !== 'string') return false
  const normalized = name.trim().replace(/\s+/g, ' ').toUpperCase()
  return normalized === TRAINING_OPPONENT_NAME
}

export const COMBAT_SPEED_STORAGE_KEY = 'bitbrawler_combat_speed'
export const COMBAT_SPEED_OPTIONS = [1, 2, 4]
export const COMBAT_SPEED_TOGGLE_SELECTOR = '.combat-speed-toggle'
export const COMBAT_SPEED_SETTINGS_SELECTOR = '[role="radiogroup"][aria-label="Combat speed"]'

export function isCombatSpeed(value) {
  return typeof value === 'number' && COMBAT_SPEED_OPTIONS.includes(value)
}

export function parseCombatSpeed(value) {
  return isCombatSpeed(value) ? value : null
}

export function parseCombatSpeedText(text) {
  if (typeof text !== 'string' || !text) return null
  const match = text.match(/x\s*([124])/i)
  if (!match) return null
  const num = parseInt(match[1], 10)
  return isCombatSpeed(num) ? num : null
}

export function getCombatSpeedFromStorageRaw(raw) {
  if (raw === null || raw === undefined || raw === '') return 1
  try {
    const parsed = JSON.parse(raw)
    if (isCombatSpeed(parsed)) return parsed
  } catch {
  }
  const asNum = parseInt(String(raw), 10)
  if (isCombatSpeed(asNum)) return asNum
  return 1
}

export function nextCombatSpeed(current) {
  if (current === 1) return 2
  if (current === 2) return 4
  if (current === 4) return 1
  return 1
}

export const SITE_DOWN_ERROR_PREFIX = 'SITE_DOWN'

// Pages d'erreur d'hebergement : on veut les detecter vite, sinon le bot
// "collecte" des stats d'une page 402/500 et les remonte comme si c'etait
// un run de jeu valide.
const ERROR_PAGE_MARKERS = [
  '402',
  'payment required',
  'deployment protection',
  'error code: 1101',
  'deployment_disabled',
]

const GAME_CONTENT_MARKERS = ['battle energy', 'auto mode', 'enter arena', 'login', 'create', 'arena']

export function isSiteDownStatus(status) {
  return typeof status === 'number' && Number.isFinite(status) && status >= 400
}

export function looksLikeErrorPage(bodyText) {
  if (typeof bodyText !== 'string' || bodyText.length === 0) return false
  const lower = bodyText.toLowerCase()
  return ERROR_PAGE_MARKERS.some(marker => lower.includes(marker))
}

export function hasGameContent(bodyText) {
  if (typeof bodyText !== 'string' || bodyText.length === 0) return false
  const lower = bodyText.toLowerCase()
  return GAME_CONTENT_MARKERS.some(marker => lower.includes(marker))
}

export function buildSiteDownMessage(status, url) {
  return `${SITE_DOWN_ERROR_PREFIX}: HTTP ${status} on ${url}`
}

export function buildSiteDownBodyMessage(url) {
  return `${SITE_DOWN_ERROR_PREFIX}: error page served on ${url} (no game selector)`
}

export function throwIfSiteDownResponse(response, url) {
  const status = typeof response?.status === 'function' ? response.status() : response?.status
  if (isSiteDownStatus(status)) {
    throw new Error(buildSiteDownMessage(status, url))
  }
}

export function throwIfErrorPageBody(bodyText, url, hasGameSelector) {
  const gamePresent = typeof hasGameSelector === 'boolean' ? hasGameSelector : hasGameContent(bodyText)
  if (looksLikeErrorPage(bodyText) && !gamePresent) {
    throw new Error(buildSiteDownBodyMessage(url))
  }
}

export function classifyRunError(message) {
  const text = String(message ?? '')
  if (text.includes(SITE_DOWN_ERROR_PREFIX)) return 'site_down'
  if (text.includes('locator.waitFor') || text.includes('waitFor')) return 'flaky_locator'
  return 'other'
}

export function determineNextFightType(pvpSinceLastPve, pveRatio, pveOnly, characterLevel = null, pvpUnlockLevel = 1) {
  if (characterLevel !== null && characterLevel < pvpUnlockLevel) {
    return { type: 'pve', pvpSinceLastPve: 0 }
  }
  if (pveOnly) {
    return { type: 'pve', pvpSinceLastPve: 0 }
  }
  if (pveRatio <= 0) {
    return { type: 'pvp', pvpSinceLastPve: pvpSinceLastPve + 1 }
  }
  const pvpPerPve = Math.max(1, Math.round(1 / pveRatio) - 1)
  if (pvpSinceLastPve >= pvpPerPve) {
    return { type: 'pve', pvpSinceLastPve: 0 }
  }
  return { type: 'pvp', pvpSinceLastPve: pvpSinceLastPve + 1 }
}

export function decideFightTypeForIndex({ forcedPvp, pvpSinceLastPve, pveRatio, pveOnly, characterLevel = null, pvpUnlockLevel = 1 }) {
  if (forcedPvp) {
    return { type: 'pvp', pvpSinceLastPve: pvpSinceLastPve + 1 }
  }
  return determineNextFightType(pvpSinceLastPve, pveRatio, pveOnly, characterLevel, pvpUnlockLevel)
}

export function resolveRunPvpSinceLastPve(state, runKey) {
  if (!state || typeof state !== 'object') return 0
  if (state.run !== runKey) return 0
  const value = state.pvp_since_last_pve
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0
  return Math.floor(value)
}

export const AUTO_MODE_ARENA_LABEL = 'AUTO MODE'

export function isAutoModeArenaStatus(status) {
  if (!status || typeof status !== 'object') return false
  const label = String(status.fightButtonLabel ?? '').trim().toUpperCase()
  return label === AUTO_MODE_ARENA_LABEL
}

export function classifyArenaSkipReason({ fightsAvailable, fightButtonLabel } = {}) {
  if (isAutoModeArenaStatus({ fightButtonLabel })) return 'auto_mode'
  if (typeof fightsAvailable === 'number' && Number.isFinite(fightsAvailable)) {
    return fightsAvailable > 0 ? 'not_attackable' : 'no_energy'
  }
  return 'exhausted'
}

export const FIGHT_START_GRACE_MS = 3000

export function isAttackableArenaStatus(status) {
  if (!status || typeof status !== 'object') return false
  if (status.isPveLocked) return false
  if (status.isResting) return false
  if (status.isSearching) return false
  if (status.isResolving) return false
  if (status.fightButtonVisible !== true) return false
  if (status.fightButtonEnabled !== true) return false
  const label = String(status.fightButtonLabel ?? '')
  return label.includes('FIGHT') || label.includes('ATTACK BOSS')
}

export function shouldFallbackToPvpAfterPveCta({ isPve, arenaStatus } = {}) {
  return Boolean(isPve)
    && arenaStatus?.fightButtonVisible === true
    && arenaStatus?.fightButtonEnabled !== true
    && !arenaStatus?.isPveLocked
    && !isAttackableArenaStatus(arenaStatus)
}

export function didFightStart(status) {
  if (!status || typeof status !== 'object') return false
  const body = String(status.bodyText ?? '')
  if (body.includes('No opponents found')) return true
  if (/(VICTORY|DEFEAT|DRAW)/.test(body)) return true
  if (body.includes('RESOLVING')) return true
  if (status.isResolving) return true
  const label = String(status.fightButtonLabel ?? '')
  if (label.includes('RESOLVING')) return true
  return status.fightButtonVisible === false
}

export function shouldSkipForEnergy(fightsAvailable) {
  return (
    typeof fightsAvailable === 'number'
    && Number.isFinite(fightsAvailable)
    && fightsAvailable <= 0
  )
}

export function capFightAttempts(fightsPerRun, fightsAvailable) {
  if (
    typeof fightsAvailable !== 'number'
    || !Number.isFinite(fightsAvailable)
    || fightsAvailable < 0
  ) return fightsPerRun
  return Math.min(fightsPerRun, fightsAvailable)
}

export function aggregateSkipReasons(skippedFights) {
  const summary = {}
  if (!Array.isArray(skippedFights)) return summary
  for (const skip of skippedFights) {
    const reason = skip && typeof skip.reason === 'string' && skip.reason ? skip.reason : 'unknown'
    summary[reason] = (summary[reason] || 0) + 1
  }
  return summary
}

export function formatSkipSummary(summary) {
  if (!summary || typeof summary !== 'object') return ''
  const entries = Object.entries(summary).filter(([, count]) => typeof count === 'number' && count > 0)
  if (entries.length === 0) return ''
  entries.sort((a, b) => b[1] - a[1])
  return `skipped: ${entries.map(([reason, count]) => `${count} ${reason}`).join(', ')}`
}

export const QA_COHORT_CONTRACT_VERSION = 'QA-COHORT-V2'
export const QA_COHORT_CONTRACT_DATE = '2026-12-03'

/**
 * Cohortes QA v2 (#1230, #1450).
 *
 * Contrat QA-COHORT-V2 : le profil de dépense est dérivé du membre de flotte
 * (`fleet_member`) quand il est présent, car les bandes de flotte sont la
 * source de vérité des brackets de niveau. Le fallback level-based ne sert
 * qu'aux runs historiques sans `fleet_member` (antérieurs au 19/10, ou runs
 * hors flotte). Les runs sans cohorte résolue restent `unsegmented` en analyse.
 *
 * `QA_COHORT` force un profil pour un run ciblé.
 */
export function resolveShopCohort(cohorts, level, explicitName = null, fleetMember = null) {
  if (!Array.isArray(cohorts) || cohorts.length === 0) return null
  if (explicitName) {
    const forced = cohorts.find((cohort) => cohort && cohort.name === explicitName)
    if (forced) return forced
    return null
  }
  if (typeof fleetMember === 'string' && fleetMember.length > 0) {
    const byMember = cohorts.find((cohort) => cohort && cohort.name === fleetMember)
    if (byMember) {
      if (typeof level !== 'number' || !Number.isFinite(level)) return null
      const min = typeof byMember.minLevel === 'number' ? byMember.minLevel : 0
      const max = typeof byMember.maxLevel === 'number' ? byMember.maxLevel : Number.MAX_SAFE_INTEGER
      return level >= min && level <= max ? byMember : null
    }
  }
  if (typeof level !== 'number' || !Number.isFinite(level)) return null
  const band = cohorts.find((cohort) => {
    if (!cohort) return false
    const min = typeof cohort.minLevel === 'number' ? cohort.minLevel : 0
    const max = typeof cohort.maxLevel === 'number' ? cohort.maxLevel : Number.MAX_SAFE_INTEGER
    return level >= min && level <= max
  })
  return band ?? null
}

/**
 * Un profil QA n'achète une offre que si son prix tient dans son budget de
 * dépense. Sans budget (runs historiques, budget désactivé), on garde le
 * comportement d'avant : seule l'affordabilité (essence) décide.
 */
export function isPurchaseWithinBudget(price, budget) {
  if (typeof price !== 'number' || !Number.isFinite(price)) return false
  if (typeof budget !== 'number' || !Number.isFinite(budget) || budget <= 0) return true
  return price <= budget
}

export const OVERLAY_DISMISS_NONE = 'none'
export const OVERLAY_DISMISS_RETURN_RITUAL = 'return-ritual'
export const OVERLAY_DISMISS_INVENTORY = 'inventory'
export const OVERLAY_DISMISS_COMBAT = 'combat'

export function resolveOverlayDismissTarget(visible = {}) {
  if (!visible || typeof visible !== 'object') return OVERLAY_DISMISS_NONE
  if (visible.returnRitual === true) return OVERLAY_DISMISS_RETURN_RITUAL
  if (visible.inventory === true) return OVERLAY_DISMISS_INVENTORY
  if (visible.combat === true) return OVERLAY_DISMISS_COMBAT
  return OVERLAY_DISMISS_NONE
}

export const RETRO_MODAL_DISMISS_NONE = 'none'
export const RETRO_MODAL_DISMISS_PRIMARY_BUTTON = 'primary-button'
export const RETRO_MODAL_DISMISS_BACKDROP = 'backdrop'

export function resolveRetroModalDismissAction(input = {}) {
  const { overlayVisible, primaryButtonVisible } = input && typeof input === 'object' ? input : {}
  if (overlayVisible !== true) return RETRO_MODAL_DISMISS_NONE
  if (primaryButtonVisible === true) return RETRO_MODAL_DISMISS_PRIMARY_BUTTON
  return RETRO_MODAL_DISMISS_BACKDROP
}

export function resolveBlockedAtPrice(offers, budget) {
  if (typeof budget !== 'number' || !Number.isFinite(budget) || budget <= 0) return null
  const prices = (Array.isArray(offers) ? offers : [])
    .filter(offer => offer
      && offer.affordable === true
      && typeof offer.price === 'number'
      && Number.isFinite(offer.price)
      && offer.price > budget)
    .map(offer => offer.price)
  return prices.length > 0 ? Math.min(...prices) : null
}

/**
 * Sélectionne l'index d'offre à tenter dans le shop QA avec une rotation
 * déterministe qui garantit que chaque price point abordable-dans-le-budget
 * est tenté au moins une fois par cycle.
 * 
 * @param {Array} offers - Tableau d'offres avec propriété `affordable`
 * @param {number} budget - Budget de la cohorte
 * @param {number} day - Numéro du jour (0-based)
 * @param {number} cohortIndex - Index de la cohorte
 * @returns {number|null} Index de l'offre à tenter, ou null si aucune offre éligible
 */
export function pickShopAttemptIndex(offers, budget, day, cohortIndex) {
  if (!Array.isArray(offers) || offers.length === 0) return null
  if (typeof day !== 'number' || !Number.isFinite(day) || day < 0) return null
  if (typeof cohortIndex !== 'number' || !Number.isFinite(cohortIndex) || cohortIndex < 0) return null
  
  // Filtrer les offres abordables dans le budget
  const eligibleOffers = offers.filter(offer => 
    offer && 
    offer.affordable === true && 
    isPurchaseWithinBudget(offer.price, budget)
  )
  
  // Si aucune offre n'est éligible, retourner null
  if (eligibleOffers.length === 0) return null
  
  // Si une seule offre est éligible, la choisir directement
  if (eligibleOffers.length === 1) {
    return offers.indexOf(eligibleOffers[0])
  }
  
  // Rotation déterministe : (jour + index de cohorte) modulo nombre d'offres éligibles
  // Le double modulo (+ eligibleOffers.length) garantit un index positif
  const rotationIndex = ((day + cohortIndex) % eligibleOffers.length + eligibleOffers.length) % eligibleOffers.length
  const selectedOffer = eligibleOffers[rotationIndex]
  
  // Retourner l'index original dans le tableau d'offres complet
  return offers.indexOf(selectedOffer)
}
