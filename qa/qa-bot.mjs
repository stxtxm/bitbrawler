import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs'
import { join, dirname, resolve } from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import config from './qa-bot.config.js'
import {
  parseLevelFromText,
  parseAscensionLevel,
  parseProgressionCurve,
  parseResultXpPopup,
  getTotalXpForLevel,
  isTrainingOpponentName,
  persistentNameForGeneration,
  shouldForcePersistentReset,
  PERSISTENT_RESET_LEVEL_HEADROOM,
  COMBAT_SPEED_STORAGE_KEY,
  COMBAT_SPEED_SETTINGS_SELECTOR,
  getCombatSpeedFromStorageRaw,
  SITE_DOWN_ERROR_PREFIX,
  throwIfSiteDownResponse,
  throwIfErrorPageBody,
  hasGameContent,
  decideFightTypeForIndex,
  FIGHT_START_GRACE_MS,
  isAttackableArenaStatus,
  shouldFallbackToPvpAfterPveCta,
  didFightStart,
  shouldSkipForEnergy,
  capFightAttempts,
  aggregateSkipReasons,
  formatSkipSummary,
  resolveShopCohort,
  isPurchaseWithinBudget,
  resolveBlockedAtPrice,
  resolveReusableDailyCharacter,
  shouldReplaceExhaustedCharacter,
  isQaRunFailed,
  classifyQaRunErrors,
  resolveRunPvpSinceLastPve,
  isAutoModeArenaStatus,
  classifyArenaSkipReason,
  selectFleetMember,
  resolvePersistentCharacter,
  resolveFleetBandViolation,
  isFleetMemberInBand,
  resolveFightBudget,
  resolveOverlayDismissTarget,
  resolveRetroModalDismissAction,
  OVERLAY_DISMISS_RETURN_RITUAL,
  OVERLAY_DISMISS_INVENTORY,
  OVERLAY_DISMISS_COMBAT,
  RETRO_MODAL_DISMISS_PRIMARY_BUTTON,
  RETRO_MODAL_DISMISS_BACKDROP,
  pickShopAttemptIndex,
} from '../src/utils/qa-bot-helpers.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const STATS_FILE = join(__dirname, config.statsFile)
const STATE_FILE = join(__dirname, config.stateFile)
const SCREENSHOTS_DIR = join(__dirname, config.screenshotsDir)
const QA_TIME_ZONE = config.timeZone || 'Europe/Paris'

let runStartTime = Date.now()
let suppressInventoryHandler = false
let suppressReturnRitualHandler = false
let suppressOfflineGainsHandler = false
/** QA Combat Fleet (#1387 Phase 1): fleet member selected for the current run
 *  — shared with persistQaState so the per-member bookkeeping lands in state. */
let activeFleetMember = null

// Raid boss constants (mirror src/config/gameRules.ts BOSS.* and src/data/bossAssets.ts)
const BOSS_UNLOCK_LEVEL = 20
const BOSS_NAME = 'VOID TITAN'

function elapsedRunMs() {
  return Date.now() - runStartTime
}

function timeBudgetRemainingMs() {
  return Math.max(0, config.timeBudgetMs - elapsedRunMs())
}

function timeBudgetExceeded() {
  return timeBudgetRemainingMs() <= 0
}

function createSkippedForgeResult(reason) {
  return {
    visited: false,
    essence_before: null,
    essence_after_salvage: null,
    essence_after_fusion: null,
    essence_after_upgrade: null,
    items_before: null,
    salvage_attempted: false,
    salvage_succeeded: false,
    fusion_attempted: false,
    fusion_succeeded: false,
    upgrade_attempted: false,
    upgrade_succeeded: false,
    essence_after: null,
    items_after: null,
    salvage_essence_gained: null,
    fusion_cost: null,
    upgrade_cost: null,
    skipped: true,
    skip_reason: reason,
  }
}

function createSkippedShopResult(reason) {
  return {
    visited: false,
    offers_count: 0,
    purchased: false,
    offer_type: null,
    item_rarity: null,
    cost: null,
    essence_before: null,
    essence_after: null,
    skipped: true,
    skip_reason: reason,
    shop_data: { offers: [], purchased_offer: null, essence_after_purchase: null },
  }
}

const ABORT_REASON = {
  SITE_DOWN: 'site_down',
  CHARACTER_BOOTSTRAP: 'character_bootstrap',
}

function normalizeAbortReason(err) {
  const message = String(err?.message ?? err ?? '')
  if (message.includes(SITE_DOWN_ERROR_PREFIX)) return ABORT_REASON.SITE_DOWN
  if (/could not be created or reused|Character creation did not reach arena|random name button not found|App-generated random name was empty|Could not create a QA fighter from app-generated names/i.test(message)) {
    return ABORT_REASON.CHARACTER_BOOTSTRAP
  }
  return null
}

function persistAbortedRun(runKey, runRecord, reason) {
  const state = loadState()
  const nextState = {
    ...state,
    run: runKey,
    last_abort_at: new Date().toISOString(),
    last_abort_reason: reason,
    last_abort_character: runRecord.character ?? state.character ?? null,
    exhausted: state.run === runKey ? state.exhausted === true : false,
  }

  if (reason === ABORT_REASON.CHARACTER_BOOTSTRAP) {
    nextState.character = null
    nextState.character_type = null
    nextState.exhausted = false
    nextState.persistent_reset_ready = true
    if (activeFleetMember?.name && nextState.fleet && nextState.fleet[activeFleetMember.name]) {
      nextState.fleet = {
        ...nextState.fleet,
        [activeFleetMember.name]: {
          ...nextState.fleet[activeFleetMember.name],
          character: null,
          exhausted: false,
          last_run_failed: true,
          needs_reseed: true,
          band_violation: runRecord.fleet_band_violation ?? nextState.fleet[activeFleetMember.name]?.band_violation ?? null,
          last_abort_reason: reason,
          last_abort_at: nextState.last_abort_at,
        },
      }
    }
  }

  saveState(nextState)
}

async function isTabLocked(tabLocator) {
  const tab = tabLocator.first()
  if (await tab.isDisabled().catch(() => false)) return true
  const title = await tab.getAttribute('title').catch(() => null)
  return title !== null && title.includes('Unlocks at LVL')
}

function getZonedParts(date = new Date(), timeZone = QA_TIME_ZONE) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })

  const parts = formatter.formatToParts(date)
  const values = {}
  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value
    }
  }

  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  }
}

function dateKey(date = new Date(), timeZone = QA_TIME_ZONE) {
  const parts = getZonedParts(date, timeZone)
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
}

function getZonedWeekday(date = new Date(), timeZone = QA_TIME_ZONE) {
  const parts = getZonedParts(date, timeZone)
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay()
}

function getAppUrl(path) {
  return new URL(path, config.baseUrl).toString()
}

// ── Persistent QA character (#731) ─────────────────────────────────────────
// The bot reuses a dedicated character (config.persistentCharacterName) across
// runs so equipment, streak, essence, shop purchases and mid-game levels
// accumulate into usable longitudinal data. On controlled reset (level cap or
// max age) a new generation of the character is created.
// Pure helpers (persistentNameForGeneration, shouldForcePersistentReset,
// resolvePersistentCharacter, parseLevelFromText) live in qa-bot-helpers.js.

function loadStats() {
  try {
    const data = readFileSync(STATS_FILE, 'utf-8')
    console.log(`   📄 Loaded stats from ${STATS_FILE}`)
    return JSON.parse(data)
  } catch (err) {
    console.log(`   📄 No existing stats at ${STATS_FILE}, starting fresh (${err.message})`)
    return []
  }
}

function saveStats(stats) {
  try {
    writeFileSync(STATS_FILE, JSON.stringify(stats, null, 2))
    console.log(`   💾 Stats written to ${STATS_FILE} (${stats.length} records)`)
  } catch (err) {
    console.error(`   ❌ Failed to write stats to ${STATS_FILE}: ${err.message}`)
    throw err
  }
}

function loadState() {
  try {
    const data = readFileSync(STATE_FILE, 'utf-8')
    console.log(`   📄 Loaded state from ${STATE_FILE}`)
    return JSON.parse(data)
  } catch (err) {
    console.log(`   📄 No existing state at ${STATE_FILE}, starting fresh (${err.message})`)
    return {}
  }
}

function saveState(state) {
  try {
    writeFileSync(STATE_FILE, JSON.stringify(state, null, 2))
    console.log(`   💾 State written to ${STATE_FILE}`)
  } catch (err) {
    console.error(`   ❌ Failed to write state to ${STATE_FILE}: ${err.message}`)
    throw err
  }
}

/** Quiet re-read of the state file (no log) — used by persistQaState when the
 *  QA Combat Fleet is active to merge the fleet map of the other members. */
function readStateQuiet() {
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf-8'))
  } catch {
    return null
  }
}

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms))
}

async function readBodyText(page) {
  return page.locator('body').innerText().catch(() => '')
}

async function readArenaStatus(page) {
  const bodyText = await readBodyText(page)
  const energyMatch = bodyText.match(/(\d+)\s*\/\s*5\s*AVAILABLE/i)
  const fightsAvailable = energyMatch ? parseInt(energyMatch[1], 10) : null
  const isPveEnergy = bodyText.includes('MONSTER ENERGY')
  const giantFightBtn = page.locator('button.primary-btn.giant-btn').first()
  const fightButtonVisible = await giantFightBtn.isVisible({ timeout: 1000 }).catch(() => false)
  const fightButtonLabel = fightButtonVisible
    ? ((await giantFightBtn.textContent().catch(() => '')) || '').trim().toUpperCase()
    : ''
  const fightButtonEnabled = fightButtonVisible
    ? !(await giantFightBtn.isDisabled().catch(() => true))
    : false
  const isResting = bodyText.includes('REST NOW') || fightButtonLabel.includes('REST NOW')
  const isResolving = bodyText.includes('RESOLVING') || fightButtonLabel.includes('RESOLVING')
  const isSearching = fightButtonLabel.includes('SEARCHING')
  const isPveLocked = fightButtonLabel.includes('LOCKED LVL')
  const hasFightCta = fightButtonLabel.includes('FIGHT')
  const bossLockedMatch = fightButtonLabel.match(/LOCKED LVL\s*(\d+)/)
  const bossLockedLevel = bossLockedMatch ? parseInt(bossLockedMatch[1], 10) : null

  return {
    bodyText,
    fightsAvailable,
    isPveEnergy,
    fightButtonVisible,
    fightButtonLabel,
    fightButtonEnabled,
    isResting,
    isResolving,
    isSearching,
    isPveLocked,
    hasFightCta,
    bossLockedLevel,
  }
}

function buildArenaStatusRecord(status) {
  return {
    fightButtonLabel: status.fightButtonLabel,
    fightButtonVisible: status.fightButtonVisible,
    fightButtonEnabled: status.fightButtonEnabled,
    fightsAvailable: status.fightsAvailable,
    isResting: status.isResting,
    hasFightCta: status.hasFightCta,
    isSearching: status.isSearching,
    isPveLocked: status.isPveLocked,
    bossLockedLevel: status.bossLockedLevel ?? null,
  }
}

async function retryArenaReload(page) {
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {})
  return await waitForArena(page, 15000)
}

async function waitForArena(page, timeout = 15000) {
  const startedAt = Date.now()
  try {
    await page.waitForFunction(
      () => {
        const path = window.location.pathname || ''
        const text = document.body.innerText || ''
        return path.includes('/arena') || text.includes('BATTLE ENERGY') || text.includes('AUTO MODE')
      },
      { timeout }
    )
    return Date.now() - startedAt
  } catch {
    return null
  }
}

async function assertPageAlive(page, url, response) {
  throwIfSiteDownResponse(response, url)
  const bodyText = await page.evaluate(() => document.body?.innerText ?? '').catch(() => '')
  if (!bodyText) return
  const hasInput = await page
    .evaluate(() => !!document.querySelector('input, button, canvas'))
    .catch(() => false)
  throwIfErrorPageBody(bodyText, url, hasInput || hasGameContent(bodyText))
}

async function openLogin(page) {
  const delays = [5000, 15000] // 5s, then 15s backoff
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const url = getAppUrl('/login')
      const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 })
      await assertPageAlive(page, url, response)
      return // success
    } catch (err) {
      if (String(err.message || '').includes(SITE_DOWN_ERROR_PREFIX)) throw err
      if (attempt === 3) {
        throw new Error(`Login page unavailable after 3 retries (last error: ${err.message})`)
      }
      console.log(`   ⚠️ Login page load failed (attempt ${attempt}/3), retrying in ${delays[attempt - 1] / 1000}s... (${err.message})`)
      await sleep(delays[attempt - 1])
    }
  }
}

async function loginCharacter(page, charName) {
  await openLogin(page)

  const nameInput = page.locator('input[name="name"], input[type="text"], .retro-input input').first()
  await nameInput.waitFor({ state: 'visible', timeout: 10000 })
  await nameInput.fill(charName)

  const submitBtn = page.locator('button:has-text("ENTER ARENA"), button:has-text("LOGIN"), button:has-text("START")').first()
  await submitBtn.waitFor({ state: 'visible', timeout: 10000 })
  await submitBtn.click()

  const arenaLoadMs = await waitForArena(page, 12000)
  if (arenaLoadMs !== null) {
    return { outcome: 'reused', arenaLoadMs }
  }

  const bodyText = await readBodyText(page)
  const currentUrl = page.url()
  if (
    bodyText.toUpperCase().includes('FIGHTER NOT FOUND') ||
    currentUrl.includes('/login')
  ) {
    return { outcome: 'missing', arenaLoadMs: null }
  }

  throw new Error(`Unable to determine login result for ${charName} (url=${currentUrl})`)
}

async function openCharacterCreation(page) {
  const delays = [5000, 15000] // 5s, then 15s backoff
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const url = getAppUrl('/create-character')
      const response = await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 })
      await assertPageAlive(page, url, response)
      return // success
    } catch (err) {
      if (String(err.message || '').includes(SITE_DOWN_ERROR_PREFIX)) throw err
      if (attempt === 3) {
        throw new Error(`Site unavailable after 3 retries (last error: ${err.message})`)
      }
      console.log(`   ⚠️ Character creation page load failed (attempt ${attempt}/3), retrying in ${delays[attempt - 1] / 1000}s... (${err.message})`)
      await sleep(delays[attempt - 1])
    }
  }
}

async function generateAppCharacterName(page) {
  const nameInput = page.locator('input[type="text"], .retro-input').first()
  await nameInput.waitFor({ state: 'visible', timeout: 10000 })

  const diceBtn = page.locator('button[aria-label="Generate Random Name"], button[title="Generate Random Name"]').first()
  if (!(await diceBtn.isVisible({ timeout: 5000 }).catch(() => false))) {
    throw new Error('Random name button not found on character creation screen')
  }

  await diceBtn.click()
  await page.waitForFunction(
    () => {
      const input = document.querySelector('input[type="text"]')
      return Boolean(input && input.value && input.value.trim().length > 0)
    },
    { timeout: 5000 }
  )

  const generatedName = (await nameInput.inputValue()).trim().toUpperCase()
  if (!generatedName) {
    throw new Error('App-generated random name was empty')
  }

  return generatedName
}

async function createCharacterFromAppGenerator(page) {
  await openCharacterCreation(page)

  for (let attempt = 1; attempt <= 5; attempt++) {
    const charName = await generateAppCharacterName(page)
    console.log(`🎲 Generated app name: ${charName} (attempt ${attempt}/5)`)

    const rollBtn = page.locator('button:has-text("ROLL STATS"), button:has-text("ROLL"), button:has-text("REROLL"), button:has-text("RANDOM")').first()
    if (await rollBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await rollBtn.click()
      await page.waitForTimeout(500)
    }

    const startBtn = page.locator('button:has-text("START GAME"), button:has-text("START"), button:has-text("CREATE"), button:has-text("FIGHT")').first()
    await startBtn.waitFor({ state: 'visible', timeout: 10000 })
    await startBtn.click()

    const arenaLoadMs = await waitForArena(page, 15000)
    if (arenaLoadMs !== null) {
      return { outcome: 'created', character: charName, arenaLoadMs }
    }

    const bodyText = await readBodyText(page)
    if (bodyText.toUpperCase().includes('NAME ALREADY TAKEN')) {
      const closeErrorBtn = page.locator('button:has-text("OK"), button:has-text("CLOSE")').first()
      if (await closeErrorBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
        await closeErrorBtn.click().catch(() => {})
        await page.waitForTimeout(500)
      }
      continue
    }

    throw new Error(`Character creation did not reach arena for generated name ${charName}`)
  }

  throw new Error('Could not create a QA fighter from app-generated names after multiple attempts')
}

async function createCharacterWithName(page, charName, { allowFreshFallback = true } = {}) {
  await openCharacterCreation(page)

  const nameInput = page.locator('input[type="text"], .retro-input').first()
  await nameInput.waitFor({ state: 'visible', timeout: 10000 })
  await nameInput.fill(charName)

  const rollBtn = page.locator('button:has-text("ROLL STATS"), button:has-text("ROLL"), button:has-text("REROLL"), button:has-text("RANDOM")').first()
  if (await rollBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await rollBtn.click()
    await page.waitForTimeout(500)
  }

  const startBtn = page.locator('button:has-text("START GAME"), button:has-text("START"), button:has-text("CREATE"), button:has-text("FIGHT")').first()
  await startBtn.waitFor({ state: 'visible', timeout: 10000 })
  await startBtn.click()

  const arenaLoadMs = await waitForArena(page, 15000)
  if (arenaLoadMs !== null) {
    return { outcome: 'created', character: charName, arenaLoadMs }
  }

  const bodyText = await readBodyText(page)
  if (bodyText.toUpperCase().includes('NAME ALREADY TAKEN')) {
    // Race: another run created the same persistent name. Log in instead.
    console.log(`   Name ${charName} already taken — logging in to reuse it`)
    const loginResult = await loginCharacter(page, charName)
    if (loginResult.outcome === 'reused') {
      return { ...loginResult, character: charName }
    }
  }

  if (!allowFreshFallback) {
    throw new Error(`Persistent fighter ${charName} could not be created or reused`)
  }
  console.log(`   Persistent fighter ${charName} could not be created or reused — falling back to a fresh app-generated QA name`)
  const fallback = await createCharacterFromAppGenerator(page)
  if (fallback.outcome === 'created') {
    return fallback
  }
  throw new Error(`Persistent fighter ${charName} could not be created or reused`)
}

async function loginOrCreateDailyCharacter(page, runKey, savedCharacterName) {
  if (savedCharacterName) {
    console.log(`🎭 Reusing daily QA fighter from state: ${savedCharacterName}`)
    const loginResult = await loginCharacter(page, savedCharacterName)
    if (loginResult.outcome === 'reused') {
      return { ...loginResult, character: savedCharacterName }
    }
    console.log(`   Stored fighter ${savedCharacterName} not found for ${runKey}, creating a new one...`)
  } else {
    console.log(`🎭 No daily QA fighter stored for ${runKey}, creating a new one...`)
  }

  const createResult = await createCharacterFromAppGenerator(page)
  if (createResult.outcome === 'created') {
    return createResult
  }

  throw new Error(`Daily QA fighter for ${runKey} could not be created or reused`)
}

async function loginOrCreatePersistentCharacter(page, runKey, charName) {
  console.log(`🎭 Persistent QA fighter: ${charName}`)
  const loginResult = await loginCharacter(page, charName)
  if (loginResult.outcome === 'reused') {
    return { ...loginResult, character: charName }
  }
  console.log(`   Persistent fighter ${charName} not found for ${runKey}, creating it...`)
  const createResult = await createCharacterWithName(page, charName)
  if (createResult.outcome === 'created') {
    return createResult
  }
  throw new Error(`Persistent QA fighter ${charName} could not be created or reused`)
}

let lastReturnRites = null

/**
 * QA fleet bootstrap (#2044): a new generation is born at level 1 and needs
 * weeks to reach its band. The app's save merge already heals a character up
 * to the level justified by its experience (`normalizeCharacter`), so we import
 * a save whose experience matches the band floor and let the app persist it.
 * The init script runs once, before the app boots, to avoid a race with the
 * in-memory save. Returns the level read back from the arena, or null.
 */
async function bootstrapFleetCharacterLevel(context, page, targetLevel) {
  if (typeof targetLevel !== 'number' || !Number.isFinite(targetLevel) || targetLevel <= 1) return null
  const level = Math.floor(targetLevel)
  const targetXp = getTotalXpForLevel(level)
  const flagPrefix = `qa_bootstrap_level_${level}_`
  try {
    await context.addInitScript(({ targetXp, flagPrefix }) => {
      try {
        const key = 'bitbrawler_active_char'
        const raw = localStorage.getItem(key)
        if (!raw) return
        const char = JSON.parse(raw)
        if (!char || typeof char !== 'object' || !char.id) return
        const flagKey = `${flagPrefix}${char.id}`
        if (localStorage.getItem(flagKey) === '1') return
        const currentXp = typeof char.experience === 'number' && Number.isFinite(char.experience) ? char.experience : 0
        if (currentXp < targetXp) {
          char.experience = targetXp
          localStorage.setItem(key, JSON.stringify(char))
        }
        localStorage.setItem(flagKey, '1')
      } catch {
        // localStorage unavailable (about:blank) or corrupted save: skip.
      }
    }, { targetXp, flagPrefix })
    console.log(`   🚀 Fleet bootstrap: importing a save at LVL ${level} (${targetXp} XP)`)
    await page.reload({ waitUntil: 'networkidle', timeout: 30000 }).catch(() => {})
    await waitForArena(page, 15000)
    let reached = null
    const deadline = Date.now() + 8000
    while (Date.now() < deadline) {
      reached = parseLevelFromText(await readBodyText(page))
      if (typeof reached === 'number' && reached >= level) break
      await sleep(500)
    }
    console.log(`   🚀 Fleet bootstrap: LVL ${reached ?? '?'} (target ${level})`)
    return reached
  } catch (err) {
    console.log(`   ⚠️ Fleet bootstrap failed: ${err.message}`)
    return null
  }
}

async function dismissReturnRitual(page) {
  const overlay = page.locator('.return-ritual-overlay').first()
  if (await overlay.isVisible({ timeout: 2000 }).catch(() => false)) {
    const cards = overlay.locator('.return-rite-card')
    const count = await cards.count().catch(() => 0)
    const offered = []
    for (let i = 0; i < count; i += 1) {
      const testId = await cards.nth(i).getAttribute('data-testid').catch(() => null)
      if (testId) offered.push(testId.replace('return-rite-', ''))
    }
    let chosen = null
    if (count > 0) {
      await cards.first().click({ timeout: 3000 }).catch(() => {})
      chosen = offered[0] ?? null
    }
    lastReturnRites = { offered, chosen }
  }
  const claimBtn = page.locator('.return-ritual-overlay button.return-ritual-claim').first()
  if (await claimBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await claimBtn.click({ timeout: 5000 }).catch(() => {})
  }
  await page.waitForSelector('.return-ritual-overlay', { state: 'detached', timeout: 5000 }).catch(() => {})
}

async function dismissInventoryOverlay(page) {
  const closeBtn = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
  if (await closeBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
    await closeBtn.click({ force: true, timeout: 2000 }).catch(() => {})
  } else {
    await page.locator('.inventory-overlay').first().click({ force: true, timeout: 2000 }).catch(() => {})
  }
  await page.waitForSelector('.inventory-overlay', { state: 'detached', timeout: 3000 }).catch(() => {})
}

async function readVisibleOverlays(page) {
  const isVisible = (selector) =>
    page.locator(selector).first().isVisible({ timeout: 500 }).catch(() => false)
  return {
    returnRitual: await isVisible('.return-ritual-overlay'),
    inventory: await isVisible('.inventory-overlay'),
    combat: await isVisible('.combat-overlay'),
  }
}

async function dismissModals(page) {
  await page.keyboard.press('Escape').catch(() => {})
  await page.waitForTimeout(300)

  for (let pass = 0; pass < 3; pass += 1) {
    const target = resolveOverlayDismissTarget(await readVisibleOverlays(page))
    if (target === OVERLAY_DISMISS_RETURN_RITUAL) {
      await dismissReturnRitual(page)
    } else if (target === OVERLAY_DISMISS_INVENTORY) {
      await dismissInventoryOverlay(page)
    } else if (target === OVERLAY_DISMISS_COMBAT) {
      await waitForCombatOverlayHidden(page)
    } else {
      break
    }
  }

  const overlay = page.locator('.retro-modal-overlay').first()
  const overlayVisible = await overlay.isVisible({ timeout: 500 }).catch(() => false)
  const primaryBtn = overlay.locator('button.primary-btn').first()
  const primaryButtonVisible = overlayVisible && (await primaryBtn.isVisible({ timeout: 500 }).catch(() => false))
  const fallbackAction = resolveRetroModalDismissAction({ overlayVisible, primaryButtonVisible })
  if (fallbackAction === RETRO_MODAL_DISMISS_PRIMARY_BUTTON) {
    await primaryBtn.click({ timeout: 3000 }).catch(() => {})
    await page.waitForTimeout(300)
  } else if (fallbackAction === RETRO_MODAL_DISMISS_BACKDROP) {
    await overlay.click({ force: true }).catch(() => {})
    await page.waitForTimeout(300)
  }

  const lootboxResult = page.locator('.lootbox-result-overlay').first()
  if (await lootboxResult.isVisible({ timeout: 500 }).catch(() => false)) {
    await lootboxResult.click({ force: true }).catch(() => {})
    await page.waitForTimeout(300)
  }

  const overlayGone = await page
    .waitForSelector('.retro-modal-overlay', { state: 'detached', timeout: 3000 })
    .then(() => true)
    .catch(() => false)

  return overlayGone
}

export async function waitForCombatOverlayHidden(page) {
  const timeoutMs = 5000
  await page.waitForSelector('.combat-overlay', { state: 'hidden', timeout: timeoutMs }).catch(() => {})
  await page.waitForSelector('.combat-overlay', { state: 'detached', timeout: 1500 }).catch(() => {})
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const gone = await page
      .evaluate(() => {
        const el = document.querySelector('.combat-overlay')
        if (!el) return true
        const style = window.getComputedStyle(el)
        const rect = el.getBoundingClientRect()
        const visible =
          style.visibility !== 'hidden' &&
          style.display !== 'none' &&
          style.opacity !== '0' &&
          rect.width > 0 &&
          rect.height > 0
        const intercepts = style.pointerEvents !== 'none'
        return !visible && !intercepts
      })
      .catch(() => false)
    if (gone) return true
    await page.waitForTimeout(200).catch(() => {})
  }
  return false
}

async function syncAutoMode(page, desiredEnabled) {
  console.log(`🔁 Setting auto mode to ${desiredEnabled ? 'ON' : 'OFF'}...`)

  const settingsBtn = page.locator('button[aria-label="Settings"], button:has-text("SETTINGS"), [class*="settings"]').first()
  if (!(await settingsBtn.isVisible({ timeout: 5000 }).catch(() => false))) {
    console.log('   Settings button not found')
    return false
  }

  await dismissModals(page)
  await waitForCombatOverlayHidden(page)
  try {
    await settingsBtn.click({ timeout: 15000 })
  } catch (e) {
    // Pas bloquant : si le combat est déjà enregistré, on continue la capture
    // au lieu de planter le run QA sur l'interception de `.combat-overlay`.
    console.warn('   Settings click intercepted/blocked — continuing capture (warning, non bloquant):', e?.message?.slice(0, 120))
    return false
  }
  await page.waitForTimeout(1000)

  const settingsOpen = await page
    .waitForSelector('.retro-modal-overlay.settings-overlay', { state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false)
  if (!settingsOpen) {
    console.log('   Settings overlay did not open')
    return false
  }

  const autoSwitch = page.getByRole('switch', { name: 'Auto mode' }).first()
  if (!(await autoSwitch.isVisible({ timeout: 5000 }).catch(() => false))) {
    console.log('   Auto mode switch not found')
    return false
  }

  const currentValue = await autoSwitch.getAttribute('aria-checked').catch(() => null)
  const isEnabled = currentValue === 'true'
  let verified = isEnabled === desiredEnabled
  if (!verified) {
    await autoSwitch.click()
    await page.waitForTimeout(1000)
    verified = (await autoSwitch.getAttribute('aria-checked').catch(() => null)) === String(desiredEnabled)
    if (verified) {
      console.log(`   Auto mode changed to ${desiredEnabled ? 'ON' : 'OFF'} ✅`)
    } else {
      console.log('   ⚠️ First toggle attempt may have failed, retrying...')
      await autoSwitch.click({ force: true }).catch(() => {})
      await page.waitForTimeout(1000)
      verified = (await autoSwitch.getAttribute('aria-checked').catch(() => null)) === String(desiredEnabled)
      if (verified) {
        console.log(`   Auto mode changed to ${desiredEnabled ? 'ON' : 'OFF'} (after retry) ✅`)
      } else {
        console.log(`   ❌ Failed to toggle auto mode to ${desiredEnabled ? 'ON' : 'OFF'}`)
      }
    }
  } else {
    console.log(`   Auto mode already ${desiredEnabled ? 'ON' : 'OFF'}`)
  }

  const closeSettings = page.locator('button[aria-label="Close settings"], button:has-text("CLOSE"), button:has-text("OK"), .modal-close, .inventory-close').first()
  if (await closeSettings.isVisible({ timeout: 2000 }).catch(() => false)) {
    await closeSettings.click()
    await page.waitForTimeout(500)
  }

  return verified
}

async function disableAutoModeAtRunStart(page, runRecord) {
  const initialStatus = await readArenaStatus(page)
  if (!isAutoModeArenaStatus(initialStatus)) return true

  console.log('   ⚠️ AUTO MODE detected at run start — disabling it')
  await syncAutoMode(page, false)
  const arenaLoadMs = await retryArenaReload(page)
  if (arenaLoadMs !== null) {
    runRecord.load_times_ms.arena_reload = arenaLoadMs
  }
  const recheck = await readArenaStatus(page)
  runRecord.arena_status = buildArenaStatusRecord(recheck)

  if (!isAutoModeArenaStatus(recheck)) {
    console.log('   Auto mode disabled at run start ✅')
    return true
  }

  console.log('   ❌ AUTO MODE persisted after reload — fights will be skipped (auto_mode)')
  if (!runRecord.skipped_fights) runRecord.skipped_fights = []
  runRecord.skipped_fights.push({ index: 0, reason: 'auto_mode' })
  return false
}

async function getCombatSpeed(page) {
  try {
    const raw = await page.evaluate(
      (key) => {
        try {
          return localStorage.getItem(key)
        } catch {
          return null
        }
      },
      COMBAT_SPEED_STORAGE_KEY,
    )
    return getCombatSpeedFromStorageRaw(raw)
  } catch {
    return 1
  }
}

async function ensureCombatSpeed2x(page) {
  let before = await getCombatSpeed(page)
  if (before === 2) {
    console.log('   ⚡ Combat speed already 2x')
    return { before, after: 2, toggled: false }
  }
  try {
    const settingsBtn = page.locator('button[aria-label="Settings"], button:has-text("SETTINGS"), [class*="settings"]').first()
    if (await settingsBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await dismissModals(page)
      await waitForCombatOverlayHidden(page)
      try {
        await settingsBtn.click({ timeout: 15000 })
      } catch (e) {
        console.warn('   Settings click intercepted/blocked — speed left as-is (warning, non bloquant):', e?.message?.slice(0, 120))
      }
      await page.waitForTimeout(800)
      const dial = page.locator(COMBAT_SPEED_SETTINGS_SELECTOR).first()
      if (await dial.isVisible({ timeout: 2000 }).catch(() => false)) {
        const option = dial.locator('button[aria-label="Combat speed x2"]').first()
        if (await option.isVisible({ timeout: 1000 }).catch(() => false)) {
          const checked = await option.getAttribute('aria-checked').catch(() => null)
          if (checked !== 'true') {
            await option.click()
            await page.waitForTimeout(600)
            const verified = await option.getAttribute('aria-checked').catch(() => null)
            if (verified === 'true') {
              console.log('   ⚡ Combat speed toggled to 2x via settings ✅ (speed_toggled_to_2x)')
            } else {
              await option.click({ force: true }).catch(() => {})
              await page.waitForTimeout(600)
            }
          }
        }
      }
      const closeSettings2 = page.locator('button[aria-label="Close settings"], button:has-text("CLOSE"), button:has-text("OK"), .modal-close, .inventory-close').first()
      if (await closeSettings2.isVisible({ timeout: 1000 }).catch(() => false)) {
        await closeSettings2.click()
        await page.waitForTimeout(300)
      } else {
        await dismissModals(page)
      }
      const after = await getCombatSpeed(page)
      if (after === 2) return { before, after, toggled: true }
    }
  } catch {}
  try {
    await page.evaluate(
      (key, val) => {
        try {
          localStorage.setItem(key, JSON.stringify(val))
        } catch {}
      },
      COMBAT_SPEED_STORAGE_KEY,
      2,
    )
    const after = await getCombatSpeed(page)
    if (after === 2) {
      console.log('   ⚡ Combat speed set to 2x via storage fallback (speed_toggled_to_2x)')
      return { before, after, toggled: true }
    }
  } catch {}
  const afterFallback = await getCombatSpeed(page)
  console.log(`   Combat speed remains ${afterFallback}x (fallback 1x)`)
  return { before, after: afterFallback, toggled: false }
}

/**
 * Read the ascension level exposed by the arena character display.
 * Returns null when the display is absent or the attribute is unparsable.
 */
async function parseAscensionLevelFromPage(page) {
  try {
    const raw = await page
      .locator('.character-display')
      .first()
      .getAttribute('data-ascension', { timeout: 2000 })
    return parseAscensionLevel(raw)
  } catch {
    return null
  }
}

/**
 * Parse character stats (STR, VIT, DEX, LUK, INT, FOC) from the arena page.
 * Returns an object with stat keys or null if parsing fails.
 */
async function parseCharacterStats(page) {
  try {
    // Try structured selectors first (fastest, most reliable)
    const statLabels = page.locator('.compact-stat-label')
    const statValues = page.locator('.compact-stat-value')
    const labelCount = await statLabels.count()
    const valueCount = await statValues.count()

    if (labelCount > 0 && labelCount === valueCount) {
      const stats = {}
      for (let i = 0; i < labelCount; i++) {
        const label = ((await statLabels.nth(i).textContent().catch(() => '')) || '').trim().toLowerCase()
        const value = parseInt((await statValues.nth(i).textContent().catch(() => '0')) || '0', 10)
        if (label && !isNaN(value)) {
          stats[label] = value
        }
      }
      if (Object.keys(stats).length >= 4) return stats
    }

    // Fallback: parse from body text patterns like "STR 10" / "VIT 12"
    const text = await page.locator('body').innerText().catch(() => '')
    const statPatterns = [
      { key: 'str', patterns: [/STR\s*[:\-]?\s*(\d+)/i, /strength\s*[:\-]?\s*(\d+)/i] },
      { key: 'vit', patterns: [/VIT\s*[:\-]?\s*(\d+)/i, /vitality\s*[:\-]?\s*(\d+)/i] },
      { key: 'dex', patterns: [/DEX\s*[:\-]?\s*(\d+)/i, /dexterity\s*[:\-]?\s*(\d+)/i] },
      { key: 'luk', patterns: [/LUK\s*[:\-]?\s*(\d+)/i, /luck\s*[:\-]?\s*(\d+)/i] },
      { key: 'int', patterns: [/INT\s*[:\-]?\s*(\d+)/i, /intelligence\s*[:\-]?\s*(\d+)/i] },
      { key: 'foc', patterns: [/FOC\s*[:\-]?\s*(\d+)/i, /focus\s*[:\-]?\s*(\d+)/i] },
    ]

    const stats = {}
    for (const { key, patterns } of statPatterns) {
      for (const pattern of patterns) {
        const match = text.match(pattern)
        if (match) {
          stats[key] = parseInt(match[1], 10)
          break
        }
      }
    }
    if (Object.keys(stats).length >= 4) return stats

    return null
  } catch {
    console.log(`   ⚠️ Could not parse character stats`)
    return null
  }
}

/**
 * Parse max HP from the arena page.
 * The game restores HP after every fight, so current HP always equals max HP.
 * Returns the max HP number or null.
 */
async function parseMaxHp(page) {
  try {
    // The .stat-val element shows the max HP text (e.g. "164")
    const hpStatVal = page.locator('.stat-val').first()
    const maxHpText = ((await hpStatVal.textContent().catch(() => '')) || '').trim()
    const maxHp = parseInt(maxHpText, 10)
    if (!isNaN(maxHp) && maxHp > 0) return maxHp

    // Fallback: body text patterns
    const text = await page.locator('body').innerText().catch(() => '')
    const match = text.match(/HP\s*[:\-]?\s*(\d+)/i) || text.match(/(\d+)\s*HP/i)
    if (match) {
      const hp = parseInt(match[1], 10)
      if (!isNaN(hp) && hp > 0) return hp
    }

    return null
  } catch (err) {
    console.log(`   ⚠️ Could not parse max HP: ${err.message}`)
    return null
  }
}

/**
 * Parse character XP from the arena page body text.
 * Returns { current, max } or null.
 */
function parseXpFromText(text) {
  const match = text.match(/(\d+)\s*\/\s*(\d+)\s*XP/i)
  return match ? { current: parseInt(match[1]), max: parseInt(match[2]) } : null
}

async function readResultXpGained(page) {
  const popupText = await page.locator('.result-xp-popup').first().textContent({ timeout: 1000 }).catch(() => '')
  const fromPopup = parseResultXpPopup(popupText)
  if (fromPopup !== null) return fromPopup
  const resultText = await page.locator('.combat-result').first().innerText({ timeout: 500 }).catch(() => '')
  return parseResultXpPopup(resultText)
}

async function parseProgressionCurveFromPage(page, level) {
  try {
    const xpTextEl = page.locator('.xp-text').first()
    const xpText = (await xpTextEl.textContent({ timeout: 1000 }).catch(() => '')) || ''
    const fromBar = parseProgressionCurve(xpText, level)
    if (fromBar) return fromBar

    const bodyText = await page.locator('body').innerText().catch(() => '')
    return parseProgressionCurve(bodyText, level)
  } catch {
    return null
  }
}

/**
 * Parse the idle efficiency panel (essence/min, next level ETA, ratios).
 * Returns structured data or null if panel not visible.
 */
async function parseEfficiencyPanel(page) {
  try {
    const panel = page.locator('.idle-efficiency').first()
    if (!(await panel.isVisible({ timeout: 1000 }).catch(() => false))) {
      return null
    }

    const essenceMinEl = page.locator('.eff-rate.eff-essence strong').first()
    const nextLevelEl = page.locator('.eff-rate.eff-next strong').first()
    const powerEl = page.locator('.eff-stat.eff-power strong').first()
    const speedEl = page.locator('.eff-stat.eff-speed strong').first()
    const magicEl = page.locator('.eff-stat.eff-magic strong').first()
    const intervalEl = page.locator('.eff-stat.eff-interval strong').first()
    const streakBonusEl = page.locator('.eff-streak').first()

    const essenceMinText = ((await essenceMinEl.textContent().catch(() => '')) || '').trim()
    const nextLevelText = ((await nextLevelEl.textContent().catch(() => '')) || '').trim()
    const powerText = ((await powerEl.textContent().catch(() => '')) || '').trim()
    const speedText = ((await speedEl.textContent().catch(() => '')) || '').trim()
    const magicText = ((await magicEl.textContent().catch(() => '')) || '').trim()
    const intervalText = ((await intervalEl.textContent().catch(() => '')) || '').trim()
    const streakText = ((await streakBonusEl.textContent().catch(() => '')) || '').trim()

    const essenceMatch = essenceMinText.match(/[\d.]+/)
    const intervalMatch = intervalText.match(/[\d.]+/)

    return {
      visible: true,
      essence_per_min: essenceMatch ? parseFloat(essenceMatch[0]) : null,
      next_level_eta: nextLevelText || null,
      power_ratio: powerText || null,
      speed_ratio: speedText || null,
      magic_mult: magicText || null,
      interval: intervalMatch ? intervalMatch[0] + 's' : null,
      streak_bonus: streakText || null,
    }
  } catch (err) {
    console.log(`   ⚠️ Could not parse efficiency panel: ${err.message}`)
    return null
  }
}

/**
 * Parse the essence badge value from the arena header.
 * Returns { visible, value, displayed } or null if not visible.
 */
async function parseEssenceBadge(page) {
  try {
    const badge = page.locator('.essence-badge').first()
    if (!(await badge.isVisible({ timeout: 1000 }).catch(() => false))) {
      return { badge_visible: false, value: null, displayed_as_fractional: false }
    }

    const text = ((await badge.textContent().catch(() => '')) || '').trim()
    const cleaned = text.replace(/[^\d.]/g, '')
    const value = cleaned ? parseFloat(cleaned) : null
    const isFractional = cleaned.includes('.')

    return {
      badge_visible: true,
      value,
      displayed_as_fractional: isFractional,
    }
  } catch {
    return { badge_visible: false, value: null, displayed_as_fractional: false }
  }
}

/**
 * Check if level-up FX elements are currently visible in the idle scene.
 */
async function parseLevelUpFx(page) {
  try {
    const charSlot = page.locator('.idle-character-slot').first()
    const hasGlow = (await charSlot.getAttribute('class').catch(() => '')) || ''
    const glowApplied = hasGlow.includes('glow-levelup')

    const floatText = page.locator('.levelup-float-text').first()
    const floatVisible = await floatText.isVisible({ timeout: 300 }).catch(() => false)

    let level = null
    if (floatVisible) {
      const lvlText = await page.locator('.levelup-float-lvl').first().textContent().catch(() => '')
      const match = (lvlText || '').match(/(\d+)/)
      level = match ? parseInt(match[1]) : null
    }

    return {
      detected: glowApplied || floatVisible,
      glow_class_applied: glowApplied,
      float_text_shown: floatVisible,
      level,
    }
  } catch {
    return { detected: false, glow_class_applied: false, float_text_shown: false, level: null }
  }
}

async function captureComebackState(page) {
  const result = {
    second_wind_essence: null,
    recovery_quest_active: null,
    recovery_claimed: null,
  }

  try {
    const observed = await page.evaluate(() => {
      const readJson = (key) => {
        try {
          const raw = localStorage.getItem(key)
          return raw ? JSON.parse(raw) : null
        } catch {
          return null
        }
      }

      let activeChar = readJson('bitbrawler_active_char')
      if (!activeChar || typeof activeChar !== 'object') {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (!key || !key.startsWith('bitbrawler_active_char')) continue
          const value = readJson(key)
          if (value && typeof value === 'object' && (Array.isArray(value.fightHistory) || value.id || value.seed)) {
            activeChar = value
            break
          }
        }
      }

      const charId = activeChar && typeof activeChar === 'object'
        ? (activeChar.id ?? activeChar.seed ?? null)
        : null

      let quest = null
      let atlasRaw = null
      if (typeof charId === 'string' && charId.length > 0) {
        quest = readJson(`recovery_quest_${charId}`)
        atlasRaw = localStorage.getItem(`comeback_atlas_${charId}`)
      }

      if (!quest || !atlasRaw) {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (!key) continue
          if (!quest && key.startsWith('recovery_quest_')) {
            quest = readJson(key)
          }
          if (atlasRaw === null && key.startsWith('comeback_atlas_')) {
            atlasRaw = localStorage.getItem(key)
          }
        }
      }

      const fightHistory = Array.isArray(activeChar?.fightHistory) ? activeChar.fightHistory : null
      const defeatEssence = []
      if (fightHistory) {
        for (const entry of fightHistory) {
          if (!entry || entry.won !== false) continue
          const value = entry.essenceGained
          if (typeof value === 'number' && Number.isFinite(value)) {
            defeatEssence.push(value)
          }
        }
      }

      const badge = document.querySelector('.comeback-second-wind, [data-testid="comeback-second-wind"]')
      const questCard = document.querySelector('.comeback-recovery-quest, [data-testid="comeback-recovery-quest"]')
      const claimedBadge = document.querySelector('.comeback-claimed, [data-testid="comeback-claimed"]')

      return {
        charId: typeof charId === 'string' ? charId : null,
        quest,
        atlasRaw: typeof atlasRaw === 'string' ? atlasRaw : null,
        defeatEssence,
        hasFightHistory: Array.isArray(fightHistory),
        domSecondWind: !!badge,
        domQuestActive: !!questCard,
        domClaimed: !!claimedBadge,
      }
    })

    if (observed.hasFightHistory) {
      if (observed.defeatEssence.length > 0) {
        const total = observed.defeatEssence.reduce((sum, v) => sum + v, 0)
        result.second_wind_essence = Math.round((total / observed.defeatEssence.length) * 100) / 100
      } else {
        result.second_wind_essence = null
      }
    }

    if (observed.quest && typeof observed.quest === 'object') {
      if (observed.quest.completed === true) {
        result.recovery_quest_active = false
        if (observed.quest.claimed === true) result.recovery_claimed = true
      } else if (typeof observed.quest.expiresAt === 'number') {
        result.recovery_quest_active = Date.now() <= observed.quest.expiresAt
      } else {
        result.recovery_quest_active = true
      }
    } else if (observed.domQuestActive) {
      result.recovery_quest_active = true
    }

    if (result.recovery_claimed === null) {
      if (observed.quest && observed.quest.claimed === true) {
        result.recovery_claimed = true
      } else if (observed.domClaimed) {
        result.recovery_claimed = true
      } else if (typeof observed.atlasRaw === 'string' && /^\d+$/.test(observed.atlasRaw)) {
        const atlasCount = parseInt(observed.atlasRaw, 10)
        if (Number.isFinite(atlasCount) && atlasCount > 0) {
          result.recovery_claimed = true
        } else if (atlasCount === 0) {
          result.recovery_claimed = null
        }
      }
    }

    if (result.recovery_quest_active === null && observed.domQuestActive) {
      result.recovery_quest_active = true
    }
  } catch (err) {
    console.log(`   ⚠️ Could not capture comeback state: ${err.message}`)
  }

  return result
}

/**
 * Verify that legacy overlay elements do NOT exist in the DOM.
 * Returns { level_up_pop_overlay, stat_points_badge, all_clear }.
 */
async function verifyNoLegacyOverlay(page) {
  const levelUpOverlay = page.locator('.level-up-pop-overlay').first()
  const statPointsBadge = page.locator('.stat-points-badge').first()

  const overlayExists = await levelUpOverlay.isVisible({ timeout: 300 }).catch(() => false)
  const badgeExists = await statPointsBadge.isVisible({ timeout: 300 }).catch(() => false)

  return {
    level_up_pop_overlay: overlayExists,
    stat_points_badge: badgeExists,
    all_clear: !overlayExists && !badgeExists,
  }
}

/**
 * Capture a single snapshot of the idle PvE scene state at this moment.
 * Returns { phase, monster, xpPopup, streakBanner, levelUpFx, ... }.
 */
async function captureIdleCycleSnapshot(page) {
  const snapshot = {
    timestamp: Date.now(),
    phase: 'unknown',
    monster: null,
    xp_popup_visible: false,
    xp_value: null,
    xp_label: null,
    streak_banner_visible: false,
    streak_text: null,
    level_up_detected: false,
  }

  try {
    // Determine current phase from monster slot class
    const monsterSlot = page.locator('.idle-monster-slot').first()
    const monsterVisible = await monsterSlot.isVisible({ timeout: 200 }).catch(() => false)

    if (!monsterVisible) {
      return snapshot
    }

    const classAttr = (await monsterSlot.getAttribute('class').catch(() => '')) || ''
    if (classAttr.includes('phase-monster_appears')) snapshot.phase = 'monster_appears'
    else if (classAttr.includes('phase-combat')) snapshot.phase = 'combat'
    else if (classAttr.includes('phase-result')) snapshot.phase = 'result'
    else snapshot.phase = 'running'

    snapshot.monster = await monsterSlot.getAttribute('data-monster').catch(() => null)

    // XP popup
    const xpPopup = page.locator('.idle-big-xp').first()
    snapshot.xp_popup_visible = await xpPopup.isVisible({ timeout: 100 }).catch(() => false)
    if (snapshot.xp_popup_visible) {
      const xpValueText = await page.locator('.big-xp-value').first().textContent().catch(() => '')
      const match = (xpValueText || '').match(/(\d+)/)
      snapshot.xp_value = match ? parseInt(match[1]) : null
      snapshot.xp_label = (await page.locator('.big-xp-label').first().textContent().catch(() => '') || '').trim()
    }

    // Streak banner
    const streakBanner = page.locator('.idle-streak-banner').first()
    snapshot.streak_banner_visible = await streakBanner.isVisible({ timeout: 100 }).catch(() => false)
    if (snapshot.streak_banner_visible) {
      snapshot.streak_text = (await page.locator('.streak-text').first().textContent().catch(() => '') || '').trim()
    }

    // Level-up FX
    const fx = await parseLevelUpFx(page)
    snapshot.level_up_detected = fx.detected
  } catch {
    // Partial data better than none
  }

  return snapshot
}

/**
 * Observe idle PvE combat for a fixed duration.
 * Toggles PvE mode ON, waits for runner, polls every 500ms,
 * captures phase transitions, XP, streak, level-up FX.
 * Toggles PvE OFF at the end.
 * Returns aggregated idle_runner data.
 * If deadlineMs is provided, the polling loop stops early when it is reached
 * (global time budget guard) while still toggling PvE OFF.
 */
async function observeIdleCombat(page, durationMs = 30000, deadlineMs = null) {
  console.log(`👁️ Observing idle PvE combat for ${durationMs}ms...`)

  const result = {
    observation_duration_ms: 0,
    cycles_observed: 0,
    monsters_faced: [],
    victories: 0,
    defeats: 0,
    xp_total: 0,
    xp_events: [],
    streak_banner_shown: false,
    level_up_fx_detected: false,
    level_up_events: [],
    phase_transition_times_ms: [],
  }

  // Toggle PvE ON
  await togglePveMode(page, true)
  await page.waitForTimeout(1000)

  // Wait for idle runner to appear
  const runnerBox = page.locator('.idle-runner-box').first()
  try {
    await runnerBox.waitFor({ state: 'visible', timeout: 8000 })
    console.log('   Idle runner scene visible')
  } catch {
    console.log('   ⚠️ Idle runner scene did not appear within 8s')
    await togglePveMode(page, false)
    return result
  }

  // Wait for first monster to appear
  try {
    await page.waitForFunction(
      () => {
        const slot = document.querySelector('.idle-monster-slot')
        return slot && slot.getAttribute('data-monster')
      },
      { timeout: 8000 }
    )
    console.log('   First monster appeared')
  } catch {
    console.log('   ⚠️ No monster appeared within 8s')
    await togglePveMode(page, false)
    return result
  }

  // Polling loop
  const startTime = Date.now()
  const endTime = startTime + durationMs
  const effectiveDeadline = deadlineMs !== null ? Math.min(endTime, deadlineMs) : endTime
  let previousMonster = null
  let previousPhase = 'unknown'
  const countedXpKeys = new Set()

  while (Date.now() < effectiveDeadline) {
    await page.waitForTimeout(500)

    const snapshot = await captureIdleCycleSnapshot(page)
    if (!snapshot.monster) continue

    // Detect new cycle (monster change)
    if (snapshot.monster !== previousMonster) {
      if (previousMonster !== null) {
        result.cycles_observed++
      }
      previousMonster = snapshot.monster
      if (!result.monsters_faced.includes(snapshot.monster)) {
        result.monsters_faced.push(snapshot.monster)
      }
    }

    // Track phase transition time
    if (snapshot.phase !== previousPhase) {
      result.phase_transition_times_ms.push(Date.now() - startTime)
      previousPhase = snapshot.phase
    }

    // Capture XP on result phase (deduped by monster+value key)
    if (snapshot.phase === 'result' && snapshot.xp_popup_visible && snapshot.xp_value !== null) {
      const xpKey = `${snapshot.monster}-${snapshot.xp_value}`
      if (!countedXpKeys.has(xpKey)) {
        countedXpKeys.add(xpKey)
        result.xp_total += snapshot.xp_value
        result.xp_events.push({
          time_ms: Date.now() - startTime,
          xp: snapshot.xp_value,
          monster: snapshot.monster,
          result: snapshot.xp_label || 'unknown',
        })
        if (snapshot.xp_label?.toUpperCase().includes('VICTORY')) result.victories++
        else result.defeats++
      }
    }

    // Track streak banner
    if (snapshot.streak_banner_visible) {
      result.streak_banner_shown = true
    }

    // Track level-up FX
    if (snapshot.level_up_detected) {
      result.level_up_fx_detected = true
      result.level_up_events.push({
        time_ms: Date.now() - startTime,
        monster: snapshot.monster,
      })
    }
  }

  result.observation_duration_ms = Date.now() - startTime
  console.log(`   Observation complete: ${result.cycles_observed} cycles, ${result.victories}W/${result.defeats}L, ${result.xp_total} XP, FX:${result.level_up_fx_detected}`)

  // Toggle PvE OFF
  await togglePveMode(page, false)
  await page.waitForTimeout(1000)

  return result
}

/**
 * Reload the page and claim offline gains: Return Ritual modal (>= 1h) or the
 * legacy notification, capturing the displayed values.
 */
export async function checkOfflineGains(page, runKey) {
  console.log('💤 Checking offline gains notification...')

  const result = {
    notification_shown: false,
    modal: null,
    offline_time: null,
    fights: null,
    xp_gained: null,
    essence_gained: null,
    levels_gained: null,
    claimed: false,
  }

  suppressReturnRitualHandler = true
  suppressOfflineGainsHandler = true
  try {
    await page.reload({ waitUntil: 'networkidle', timeout: 30000 })
    await page.waitForTimeout(2000)

    const ritual = page.locator('.return-ritual-modal').first()
    const ritualVisible = await ritual
      .waitFor({ state: 'visible', timeout: 10000 })
      .then(() => true)
      .catch(() => false)

    if (ritualVisible) {
      result.notification_shown = true
      result.modal = 'return-ritual'
      console.log('   Return Ritual modal detected (absence >= 1h)')

      await page.waitForTimeout(1500)

      const windowText = ((await page.locator('.return-ritual-window').first().textContent().catch(() => '')) || '').trim()
      const absentMatch = windowText.match(/absent\s+(.+)$/i)
      result.offline_time = (absentMatch ? absentMatch[1] : windowText).trim() || null

      const readStat = async (kind) => {
        const text = ((await page.locator(`[data-testid="return-ritual-${kind}"]`).first().textContent().catch(() => '')) || '').trim()
        const numMatch = text.match(/-?[\d.]+/)
        const num = numMatch ? parseFloat(numMatch[0]) : null
        return num !== null && Number.isFinite(num) ? num : null
      }
      result.fights = await readStat('fights')
      result.xp_gained = await readStat('xp')
      result.essence_gained = await readStat('essence')
      result.levels_gained = await readStat('levels')

      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-return-ritual.png`) })

      const claimBtn = page.locator('.return-ritual-claim').first()
      if (await claimBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await claimBtn.click()
        result.claimed = await ritual
          .waitFor({ state: 'detached', timeout: 5000 })
          .then(() => true)
          .catch(() => false)
        if (result.claimed) console.log('   Return Ritual rewards claimed')
        else console.log('   ⚠️ Return Ritual still mounted after claim')
      } else {
        console.log('   ⚠️ Return Ritual claim button not found')
      }

      return result
    }

    const notification = page.locator('.idle-offline-notification').first()
    const visible = await notification.isVisible({ timeout: 8000 }).catch(() => false)

    if (!visible) {
      console.log('   No offline gains notification shown')
      return result
    }

    result.notification_shown = true
    result.modal = 'offline-notification'
    console.log('   Offline gains notification detected')

    // Capture offline time
    const timeEl = page.locator('.offline-time').first()
    result.offline_time = ((await timeEl.textContent().catch(() => '')) || '').trim()

    // Capture stat values
    const statValues = page.locator('.offline-stat-value')
    const statCount = await statValues.count().catch(() => 0)
    for (let i = 0; i < statCount; i++) {
      const text = ((await statValues.nth(i).textContent().catch(() => '')) || '').trim()
      const label = ((await page.locator('.offline-stat-label').nth(i).textContent().catch(() => '')) || '').trim().toLowerCase()
      const numMatch = text.match(/[\d.]+/)
      const num = numMatch ? parseFloat(numMatch[0]) : null

      if (label.includes('xp') && num !== null) result.xp_gained = num
      else if (label.includes('essence') && num !== null) result.essence_gained = num
      else if (label.includes('fight') && num !== null) result.fights = num
      else if (label.includes('level') && num !== null) result.levels_gained = num
    }

    // Click claim
    const claimBtn = page.locator('.offline-claim-btn').first()
    if (await claimBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await claimBtn.click()
      await page.waitForTimeout(2000)
      result.claimed = true
      console.log('   Offline rewards claimed')
    }

    await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-offline-gains.png`) })
  } catch (err) {
    console.log(`   ⚠️ Offline gains check failed: ${err.message}`)
  } finally {
    suppressReturnRitualHandler = false
    suppressOfflineGainsHandler = false
  }

  return result
}

function isEquippedItemName(name, equippedNames) {
  const normalized = (name || '').trim().toLowerCase()
  if (!normalized) return false
  return equippedNames.some((equipped) => (equipped || '').trim().toLowerCase() === normalized)
}

async function pickSalvageCard(page, equippedNames) {
  const cards = page.locator('.forge-item-card:not(.salvaged-item)')
  const count = await cards.count().catch(() => 0)
  for (let i = 0; i < count; i++) {
    const card = cards.nth(i)
    const name = ((await card.locator('.forge-item-name').textContent().catch(() => '')) || '').trim()
    const aria = ((await card.getAttribute('aria-label').catch(() => '')) || '').trim()
    const itemName = name || aria.replace(/^Salvage\s+/i, '').trim()
    if (itemName && isEquippedItemName(itemName, equippedNames)) continue
    return { card, count, itemName }
  }
  return { card: null, count, itemName: null }
}

async function equipItemInInventory(page, itemLocator) {
  if (!(await itemLocator.isVisible({ timeout: 1500 }).catch(() => false))) return false
  await itemLocator.click({ timeout: 2000 }).catch(() => {})
  await page.waitForTimeout(350)
  const equipBtn = page.locator('button[aria-label^="Equip "]').first()
  if (!(await equipBtn.isVisible({ timeout: 1200 }).catch(() => false))) return false
  if (!(await equipBtn.isEnabled().catch(() => false))) return false
  await equipBtn.click({ timeout: 2000 }).catch(() => {})
  await page.waitForTimeout(600)
  return true
}

async function equipLootboxItem(page, rewardName) {
  if (!rewardName) return false
  const rewardItem = page.getByRole('button', { name: `View ${rewardName}`, exact: true }).first()
  return equipItemInInventory(page, rewardItem)
}

async function fillEmptyLoadoutSlots(page) {
  const groups = [
    { slot: 'weapon', label: 'WEAPONS' },
    { slot: 'armor', label: 'ARMOR' },
    { slot: 'accessory', label: 'ACCESSORIES' },
  ]
  let filled = 0
  for (const { slot, label } of groups) {
    const emptySlot = page.locator(`.inv-loadout-slot.empty[data-slot="${slot}"]`).first()
    if (!(await emptySlot.isVisible({ timeout: 500 }).catch(() => false))) continue
    const group = page.locator('.inv-group').filter({ has: page.locator('.inv-group-label', { hasText: label }) }).first()
    const firstItem = group.locator('.inv-group-item').first()
    if (await equipItemInInventory(page, firstItem)) filled += 1
  }
  return filled
}

async function handleDailyLootbox(page, runKey) {
  console.log('🎁 Checking lootbox...')

  const alreadyOpen = await page.locator('.inventory-overlay').first().isVisible({ timeout: 1000 }).catch(() => false)
  if (alreadyOpen) {
    console.log('   Inventory overlay already open, closing it before the lootbox check')
    const closeLeftover = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeLeftover.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeLeftover.click().catch(() => {
        console.warn('   ⚠️ Leftover inventory close click failed, forcing backdrop dismiss')
        return dismissModals(page)
      })
    } else {
      await dismissModals(page)
    }
    await page.waitForSelector('.inventory-overlay', { state: 'detached', timeout: 3000 }).catch(() => {
      console.warn('   ⚠️ Leftover inventory overlay still attached after close')
    })
  }

  const inventoryBtn = page.locator('button[aria-label="Inventory"], button[title="Inventory"]').first()
  if (!(await inventoryBtn.isVisible({ timeout: 5000 }).catch(() => false))) {
    console.log('   Inventory button not found')
    return { available: false, opened: false, reason: 'inventory-button-missing' }
  }

  suppressInventoryHandler = true
  await inventoryBtn.click()
  await page.waitForTimeout(800)

  const prefilledSlots = await fillEmptyLoadoutSlots(page)
  if (prefilledSlots > 0) {
    console.log(`   Filled ${prefilledSlots} empty loadout slot(s) from inventory`)
  }

  const lootboxBtn = page.locator('button[aria-label="Daily lootbox roll"], .lootbox-btn').first()
  if (!(await lootboxBtn.isVisible({ timeout: 5000 }).catch(() => false))) {
    console.log('   Lootbox button not found in inventory')
    const closeInventory = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeInventory.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeInventory.click().catch(() => {
        console.warn('   ⚠️ Inventory close click failed, forcing backdrop dismiss')
        return dismissModals(page)
      })
      await page.waitForSelector('.inventory-overlay', { state: 'detached', timeout: 3000 }).catch(() => {
        console.warn('   ⚠️ Inventory overlay still attached after close')
      })
    }
    suppressInventoryHandler = false
    return { available: false, opened: false, reason: 'lootbox-button-missing' }
  }

  const label = (((await lootboxBtn.textContent().catch(() => '')) || '').trim().toUpperCase())
  const enabled = await lootboxBtn.isEnabled().catch(() => false)

  if (!enabled || label.includes('COME BACK TOMORROW')) {
    console.log('   No lootbox available today')
    const closeInventory = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeInventory.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeInventory.click().catch(() => {
        console.warn('   ⚠️ Inventory close click failed, forcing backdrop dismiss')
        return dismissModals(page)
      })
      await page.waitForSelector('.inventory-overlay', { state: 'detached', timeout: 3000 }).catch(() => {
        console.warn('   ⚠️ Inventory overlay still attached after close')
      })
    }
    suppressInventoryHandler = false
    return { available: false, opened: false, reason: 'already-opened' }
  }

  if (label.includes('INVENTORY FULL')) {
    console.log('   Lootbox blocked because inventory is full')
    const closeInventory = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeInventory.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeInventory.click().catch(() => {
        console.warn('   ⚠️ Inventory close click failed, forcing backdrop dismiss')
        return dismissModals(page)
      })
      await page.waitForSelector('.inventory-overlay', { state: 'detached', timeout: 3000 }).catch(() => {
        console.warn('   ⚠️ Inventory overlay still attached after close')
      })
    }
    suppressInventoryHandler = false
    return { available: false, opened: false, reason: 'inventory-full' }
  }

  if (!label.includes('DAILY LOOTBOX')) {
    console.log(`   Lootbox in unexpected state: ${label || 'no label'}`)
    const closeInventory = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeInventory.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeInventory.click().catch(() => {
        console.warn('   ⚠️ Inventory close click failed, forcing backdrop dismiss')
        return dismissModals(page)
      })
      await page.waitForSelector('.inventory-overlay', { state: 'detached', timeout: 3000 }).catch(() => {
        console.warn('   ⚠️ Inventory overlay still attached after close')
      })
    }
    suppressInventoryHandler = false
    return { available: false, opened: false, reason: 'unexpected-label', label }
  }

  await lootboxBtn.click()
  await page.waitForTimeout(1600)

  await page.waitForFunction(
    () => {
      const text = document.body.innerText || ''
      return text.includes('NEW ITEM') || text.includes('COME BACK TOMORROW') || text.includes('INVENTORY FULL')
    },
    { timeout: 6000 }
  ).catch(() => {})

  await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-04-lootbox.png`) })

  const rewardName = ((await page.locator('.lootbox-result-name').textContent().catch(() => '')) || '').trim()
  const rewardRarity = ((await page.locator('.lootbox-result-rarity').textContent().catch(() => '')) || '').trim()
  const bodyText = await readBodyText(page)

  if (rewardName) {
    console.log(`   Lootbox opened: ${rewardName} (${rewardRarity || 'unknown rarity'})`)
  } else {
    console.log('   Lootbox opened')
  }

  const resultOverlay = page.locator('.lootbox-result-overlay').first()
  if (await resultOverlay.isVisible({ timeout: 1500 }).catch(() => false)) {
    await resultOverlay.click({ force: true }).catch(() => {
      console.warn('   ⚠️ Lootbox result overlay click failed')
    })
    await page.waitForTimeout(500)
  }
  await page.waitForSelector('.lootbox-result-overlay', { state: 'detached', timeout: 2000 }).catch(() => {})

  const lootboxEquipped = await equipLootboxItem(page, rewardName)
  if (lootboxEquipped) {
    console.log(`   Lootbox item equipped: ${rewardName}`)
  } else if (rewardName) {
    console.warn(`   ⚠️ Could not equip lootbox item: ${rewardName}`)
  }
  const filledLoadoutSlots = await page.locator('.inv-loadout-slot.filled').count().catch(() => 0)
  console.log(`   Equipped lootbox item (${filledLoadoutSlots} filled loadout slot(s))`)

  const closeInventory = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
  if (await closeInventory.isVisible({ timeout: 2000 }).catch(() => false)) {
    await closeInventory.click().catch(() => {
      console.warn('   ⚠️ Inventory close click failed, forcing backdrop dismiss')
      return dismissModals(page)
    })
    await page.waitForSelector('.inventory-overlay', { state: 'detached', timeout: 3000 }).catch(() => {
      console.warn('   ⚠️ Inventory overlay still attached after close')
    })
    await page.waitForTimeout(300)
  }

  suppressInventoryHandler = false

  // Parse item stats from lootbox result if visible
  const statValues = await page.locator('.lootbox-stat-value').allTextContents().catch(() => [])
  const itemStats = statValues.length > 0
    ? statValues.map(s => s.trim()).filter(Boolean)
    : undefined

  return {
    available: true,
    opened: true,
    item: rewardName || null,
    rarity: rewardRarity || null,
    item_stats: itemStats?.length ? itemStats : undefined,
    raw_text: bodyText.includes('NEW ITEM') ? 'NEW ITEM' : undefined,
  }
}

function persistQaState(runKey, character, source, exhausted, extra = {}) {
  const nextState = {
    run: runKey,
    character,
    exhausted,
    updated_at: new Date().toISOString(),
    source,
    ...extra,
  }
  if (nextState.persistent_generation !== undefined && nextState.generation === undefined) {
    nextState.generation = nextState.persistent_generation
  }
  if (nextState.persistent_created_at !== undefined && nextState.created_at === undefined) {
    nextState.created_at = nextState.persistent_created_at
  }
  // QA Combat Fleet (#1387 Phase 1): keep the fleet map of the other members
  // so each member's bookkeeping survives the wholesale state rewrites.
  if (activeFleetMember) {
    const persisted = readStateQuiet()
    const previousMember = persisted?.fleet?.[activeFleetMember.name] ?? {}
    nextState.fleet = {
      ...(persisted?.fleet ?? {}),
      [activeFleetMember.name]: {
        ...previousMember,
        character,
        generation: nextState.generation ?? nextState.persistent_generation ?? null,
        created_at: nextState.created_at ?? nextState.persistent_created_at ?? null,
        last_run: new Date().toISOString(),
        exhausted: exhausted === true,
        persistent_reset_ready: nextState.persistent_reset_ready === true,
      },
    }
  }
  saveState(nextState)
}

function persistFleetMemberState(runRecord, generation = null, createdAt = null) {
  if (!activeFleetMember) return null
  const memberState = loadState()
  const currentMember = memberState?.fleet?.[activeFleetMember.name] ?? {}
  const lastRunAt = new Date().toISOString()
  const level = typeof runRecord.final_stats?.level === 'number'
    ? runRecord.final_stats.level
    : (typeof runRecord.initial_level === 'number'
      ? runRecord.initial_level
      : (typeof currentMember.level === 'number' ? currentMember.level : null))
  const bandViolation = typeof level === 'number'
    ? resolveFleetBandViolation(activeFleetMember, level)
    : (runRecord.fleet_band_violation ?? null)
  memberState.fleet = { ...(memberState?.fleet ?? {}) }
  memberState.fleet[activeFleetMember.name] = {
    ...currentMember,
    character: runRecord.character ?? currentMember.character ?? null,
    generation: generation ?? currentMember.generation ?? null,
    created_at: createdAt ?? currentMember.created_at ?? null,
    level,
    last_run: lastRunAt,
    last_run_failed: isQaRunFailed(runRecord),
    band_violation: bandViolation,
    needs_reseed: false,
  }
  saveState(memberState)
  return memberState.fleet[activeFleetMember.name]
}

async function maybeReplaceExhaustedCharacter(page, runKey, runRecord, reason) {
  if (!shouldReplaceExhaustedCharacter(runRecord.character_type)) {
    const label = runRecord.character_type === 'persistent' ? 'Persistent' : 'Fresh'
    console.log(`   ⏸️ ${label} QA fighter exhausted (${reason}) — skipping replacement`)
    return false
  }
  console.log(`♻️ Replacing QA fighter because ${reason}...`)
  const previousCharacter = runRecord.character
  const replacement = await createCharacterFromAppGenerator(page)
  runRecord.character = replacement.character
  runRecord.character_action = previousCharacter
    ? `created-after-${reason}`
    : replacement.outcome
  runRecord.replaced_character = previousCharacter
  if (replacement.arenaLoadMs !== null) {
    runRecord.load_times_ms.arena = replacement.arenaLoadMs
    console.log(`   Replacement arena loaded in ${runRecord.load_times_ms.arena}ms`)
  }
  console.log(`🎭 Active QA fighter: ${runRecord.character}`)
  persistQaState(runKey, runRecord.character, runRecord.character_action, false, {
    character_type: runRecord.character_type,
    pvp_since_last_pve: runRecord.pvp_since_last_pve ?? 0,
  })
  await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-03-arena-replacement.png`) })
}


/**
 * Toggle PvP or PvE mode through the bottom tab bar (PVE / PVP / BOSS).
 * Falls back to the legacy switches while an older bundle is still deployed.
 * Returns true on success.
 */
async function togglePveMode(page, enablePve) {
  const label = enablePve ? 'PVE' : 'PVP'
  const tab = page.locator('.arena-bottom-tabs [role="tab"]').filter({ hasText: label }).first()
  const legacy = page.locator(`button[aria-label="${enablePve ? 'PvE mode' : 'PvP mode'}"]`)

  let button = tab
  if (!(await tab.isVisible({ timeout: 1500 }).catch(() => false))) {
    if (await legacy.isVisible({ timeout: 1500 }).catch(() => false)) {
      button = legacy
    } else {
      console.log(`   ${label} tab not found — cannot toggle`)
      return false
    }
  }

  const readSelected = async () => {
    const selected = await button.getAttribute('aria-selected').catch(() => null)
    if (selected !== null) return selected === 'true'
    const checked = await button.getAttribute('aria-checked').catch(() => null)
    return checked === 'true'
  }

  if (!(await readSelected())) {
    await button.click({ timeout: 5000 })
    await page.waitForTimeout(600)

    if (await readSelected()) {
      console.log(`   Mode toggled to ${label} ✅`)
    } else {
      console.log('   ⚠️ First toggle attempt may have failed, retrying...')
      await button.click({ force: true }).catch(() => {})
      await page.waitForTimeout(600)
      if (await readSelected()) {
        console.log(`   Mode toggled to ${label} (after retry) ✅`)
      } else {
        console.log(`   ❌ Failed to toggle to ${label} mode`)
        return false
      }
    }
  }
  return true
}

/** Select the dedicated BOSS tab (returns false on legacy bundles). */
async function toggleBossTab(page) {
  const tab = page.locator('.arena-bottom-tabs [role="tab"]').filter({ hasText: 'BOSS' }).first()
  if (!(await tab.isVisible({ timeout: 1500 }).catch(() => false))) return false
  const selected = await tab.getAttribute('aria-selected').then(v => v === 'true').catch(() => false)
  if (!selected) {
    await tab.click().catch(() => {})
    await page.waitForTimeout(500)
  }
  return true
}

const EQUIPPED_SLOT_ICONS = ['⚔️', '🛡', '📿', '💍', '👑', '🧤', '👢', '🦅', '🔮', '🌟', '🗡️', '🪄', '⛓️']

const EQUIPMENT_GROUP_LABELS = new Set([
  'WEAPONS', 'ARMOR', 'ACCESSORIES', 'TRINKETS', 'SHIELDS', 'RINGS', 'AMULETS',
  'WANDS', 'STAFFS', 'BOWS', 'DAGGERS', 'HELMETS', 'BOOTS', 'GLOVES', 'CLOAKS', 'ROBES', 'CHARMS',
])

const EQUIPMENT_SLOT_FALLBACK_LABELS = new Set(['WEAPON', 'ARMOR', 'ACCESSORY'])

function sanitizeItemName(name) {
  return String(name)
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s\-–—.:*"'()\[\]{}]+/u, '')
    .replace(/[\s×]+$/u, '')
    .trim()
}

function isEquipmentGroupLabel(name) {
  const lettersOnly = String(name).replace(/[^a-zA-Z]/g, '').toUpperCase()
  return EQUIPMENT_GROUP_LABELS.has(lettersOnly)
}

function isSlotFallbackLabel(name) {
  const lettersOnly = String(name).replace(/[^a-zA-Z]/g, '').toUpperCase()
  return EQUIPMENT_SLOT_FALLBACK_LABELS.has(lettersOnly)
}

function isValidItemName(name) {
  const sanitized = sanitizeItemName(name)
  return (
    sanitized.length >= 2 &&
    /[a-zA-Z]/.test(sanitized) &&
    sanitized.toUpperCase() !== 'EMPTY' &&
    !isEquipmentGroupLabel(sanitized) &&
    !isSlotFallbackLabel(sanitized)
  )
}

function matchSlotIcon(line) {
  for (const icon of EQUIPPED_SLOT_ICONS) {
    const idx = line.indexOf(icon)
    if (idx !== -1) {
      return { icon, rest: line.slice(idx + icon.length).trim() }
    }
  }
  return null
}

/**
 * Parse equipped item slots visible in the inventory (equipped section).
 * Returns an array of { slot, name, rarity? } or empty array.
 *
 * Rarity is obtained by clicking each equipped item to reveal the detail panel
 * where `.inventory-item-rarity` is visible.
 *
 * Also attempts body-text fallback if DOM-based parsing fails.
 */
async function parseEquippedItems(page) {
  try {
    // ── Strategy 1: DOM-based parsing via inventory panel ──
    // The .inventory-overlay locator handler dismisses the overlay on EVERY
    // action while it is visible — that would close the inventory mid-parse and
    // leave the body-text fallback with no EQUIPPED section (#710). Suppress the
    // handler for the whole read and re-arm it on every exit path.
    suppressInventoryHandler = true

    // If the inventory overlay is already open (leftover from a previous step),
    // skip the button click — the panel is already visible.
    const alreadyOpen = await page.locator('.inventory-overlay').first().isVisible({ timeout: 1000 }).catch(() => false)

    if (!alreadyOpen) {
      const invBtn = page.locator('button[aria-label="Inventory"], button[title="Inventory"], button.icon-btn.inventory-btn').first()
      if (!(await invBtn.isVisible({ timeout: 2000 }).catch(() => false))) {
        console.log('   Inventory button not found, trying body text fallback')
        suppressInventoryHandler = false
        return await parseEquippedItemsFromBody(page)
      }
      await invBtn.click()
      console.log('   Clicked inventory button, waiting for panel to open...')
      await page.waitForTimeout(300)
    } else {
      console.log('   Inventory overlay already open, skipping button click')
    }

    // Wait for inventory panel to fully open — use longer timeout and retry logic
    let panelReady = false
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await page.locator('.inv-loadout-slots').waitFor({ state: 'visible', timeout: 3000 })
        panelReady = true
        break
      } catch {
        if (attempt < 2) {
          console.log(`   ⚠️ Inventory panel not ready (attempt ${attempt + 1}), retrying...`)
          await page.waitForTimeout(1000)
        }
      }
    }

    if (!panelReady) {
      console.log('   Inventory panel did not open after retries, trying body text fallback')
      suppressInventoryHandler = false
      return await parseEquippedItemsFromBody(page)
    }

    await page.waitForTimeout(600)

    const items = []
    const filledSlots = page.locator('.inv-loadout-slot.filled')
    const count = await filledSlots.count().catch(() => 0)
    console.log(`   Found ${count} filled equipment slot(s) in DOM`)
    for (let i = 0; i < count; i++) {
      const slot = filledSlots.nth(i)
      const name = await slot.locator('.inv-loadout-item-name').textContent().catch(() => null)
      const slotLabel = await slot.locator('.inv-loadout-slot-icon').textContent().catch(() => null)

      // Click the equipped item to show detail panel (reveals rarity)
      let rarity = null
      if (name) {
        const clickTarget = slot.locator('.inv-loadout-item').first()
        if (await clickTarget.isVisible({ timeout: 1000 }).catch(() => false)) {
          await clickTarget.click()
          await page.waitForTimeout(400)
          rarity = ((await page.locator('.inventory-item-rarity').textContent().catch(() => '')) || '').trim() || null
        }
      }

      if (name && name.trim().length > 0 && isValidItemName(name)) {
        items.push({ slot: slotLabel?.trim() || '?', name: name.trim(), ...(rarity ? { rarity } : {}) })
      } else {
        console.log(`   ⚠️ parseEquippedItems: skipped empty/corrupted item at slot ${i}`)
      }
    }

    // If DOM-based parsing found nothing, try body text fallback
    let parsed = items
    if (items.length === 0) {
      console.log('   DOM parsing yielded no valid items, falling back to body text parse')
      const bodyItems = await parseEquippedItemsFromBody(page)
      if (bodyItems.length > 0) parsed = bodyItems
    } else {
      console.log(`   Parsed ${items.length} equipment item(s) from DOM: ${items.map(i => `${i.slot}=${i.name}${i.rarity ? ` (${i.rarity})` : ''}`).join(', ')}`)
    }

    // Close inventory
    const closeBtn = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeBtn.click()
      await page.waitForTimeout(500)
    }

    suppressInventoryHandler = false
    return parsed
  } catch (err) {
    console.log(`   ⚠️ Could not parse equipped items via DOM: ${err.message}`)
    suppressInventoryHandler = false
    return await parseEquippedItemsFromBody(page)
  }
}

/**
 * Fallback: Parse equipped items from body text patterns.
 * Scans for slot icons (⚔️, 🛡, 📿, etc.) followed by item names.
 */
async function parseEquippedItemsFromBody(page) {
  try {
    const bodyText = await page.locator('body').innerText().catch(() => '')

    const lines = bodyText.split('\n')
    const items = []
    let inEquippedSection = false
    let equippedSectionLines = []

    for (let li = 0; li < lines.length; li++) {
      const trimmed = lines[li].trim()
      if (!trimmed) continue

      // Detect the EQUIPPED section header
      if (trimmed.toUpperCase() === 'EQUIPPED') {
        inEquippedSection = true
        continue
      }

      // Detect end of equipped section (next section header)
      if (inEquippedSection && (trimmed.toUpperCase() === 'INVENTORY' || trimmed.toUpperCase() === 'SHOP' || trimmed.includes('SLOTS'))) {
        break
      }

      if (!inEquippedSection) continue

      equippedSectionLines.push(trimmed)

      const iconMatch = matchSlotIcon(trimmed)
      if (!iconMatch) continue

      // Stop at the first inventory group label (e.g. "⚔️ WEAPONS") — the
      // equipped loadout slots come before the inventory grid in the DOM.
      if (isEquipmentGroupLabel(iconMatch.rest)) break

      let name = iconMatch.rest
      if (!isValidItemName(name)) {
        // Icon and name may be on separate lines: peek the next non-empty line
        for (let next = li + 1; next < lines.length; next++) {
          const nextTrimmed = lines[next].trim()
          if (!nextTrimmed) continue
          if (isSlotFallbackLabel(nextTrimmed)) continue
          if (nextTrimmed === 'EMPTY' || nextTrimmed === '×' || isEquipmentGroupLabel(nextTrimmed)) break
          name = nextTrimmed
          break
        }
      }

      const sanitized = sanitizeItemName(name)
      if (isValidItemName(sanitized)) {
        items.push({ slot: iconMatch.icon, name: sanitized })
      } else {
        console.log(`   ⚠️ parseEquippedItemsFromBody: skipped corrupted item at slot ${iconMatch.icon} (name="${name}" length=${name.length})`)
      }
    }

    // Debug: when the EQUIPPED section yields nothing, log the section text so
    // layout changes in InventoryPanel are diagnosable from run logs (#710).
    if (items.length === 0 && equippedSectionLines.length > 0) {
      console.log(`   🔍 parseEquippedItemsFromBody: EQUIPPED section lines (${equippedSectionLines.length}): ${JSON.stringify(equippedSectionLines.slice(0, 15))}`)
    }

    // If equipped section parsing didn't work, try a broader pattern:
    // Look for item names that appear with common equipment keywords
    if (items.length === 0) {
      const equipmentKeywords = ['SWORD', 'ARMOR', 'SHIELD', 'RING', 'AMULET', 'STAFF', 'WAND', 'BOW',
        'DAGGER', 'HELMET', 'BOOTS', 'GLOVES', 'CLOAK', 'ROBE', 'CHARM']
      for (const keyword of equipmentKeywords) {
        const idx = bodyText.toUpperCase().indexOf(keyword)
        if (idx !== -1) {
          // Extract the surrounding text as item name
          const start = Math.max(0, bodyText.lastIndexOf('\n', idx) + 1)
          const end = bodyText.indexOf('\n', idx)
          const rawLine = bodyText.substring(start, end !== -1 ? end : bodyText.length).trim()
          const line = sanitizeItemName(rawLine)
          if (line && isValidItemName(line) && line.length < 40) {
            items.push({ slot: '?', name: line })
          } else if (rawLine) {
            console.log(`   ⚠️ parseEquippedItemsFromBody: skipped corrupted keyword match (line="${rawLine}" length=${rawLine.length})`)
          }
        }
      }
    }

    if (items.length > 0) {
      console.log(`   Parsed ${items.length} equipment item(s) from body text: ${items.map(i => i.name).join(', ')}`)
    } else {
      console.log('   ⚠️ parseEquippedItemsFromBody: no equipment items found in body text (EQUIPPED section or keyword scan yielded nothing)')
    }
    return items
  } catch (err) {
    console.log(`   ⚠️ Could not parse equipped items from body text: ${err.message}`)
    return []
  }
}

/**
 * Parse lootbox streak indicator value.
 *
 * The streak indicator (`.streak-indicator`) lives inside the inventory panel,
 * so we may need to open inventory first.  If the indicator is visible directly
 * on the page (compact variant) we read it; otherwise we open inventory, read
 * the streak, and close inventory.
 *
 * Falls back to body text pattern scanning if DOM-based parsing fails.
 *
 * Returns the streak number or null.
 */
async function parseStreak(page) {
  try {
    suppressInventoryHandler = true
    const alreadyOpen = await page.locator('.inventory-overlay').first().isVisible({ timeout: 1000 }).catch(() => false)

    if (!alreadyOpen) {
      const invBtn = page.locator('button[aria-label="Inventory"], button[title="Inventory"], button.icon-btn.inventory-btn').first()
      if (!(await invBtn.isVisible({ timeout: 1000 }).catch(() => false))) {
        suppressInventoryHandler = false
        return null
      }
      await invBtn.click()
      await page.waitForTimeout(800)
    } else {
      console.log('   Inventory overlay already open, skipping button click')
    }

    try {
      await page.locator('.inv-loadout-slots').waitFor({ state: 'visible', timeout: 3000 })
    } catch {
      suppressInventoryHandler = false
      return null
    }

    const streakEl = page.locator('.inventory-overlay .streak-indicator .streak-count').first()
    let streak = null
    if (await streakEl.isVisible({ timeout: 2000 }).catch(() => false)) {
      const text = await streakEl.textContent().catch(() => '')
      if (text) {
        const match = text.match(/(\d+)/)
        if (match) streak = parseInt(match[1], 10)
      }
    }

    const closeBtn = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeBtn.click()
      await page.waitForTimeout(500)
    }

    if (streak !== null) {
      if (streak > 365) {
        console.log(`   Streak value ${streak} rejected (>365)`)
        suppressInventoryHandler = false
        return null
      }
      console.log(`   Streak from inventory panel: ${streak}`)
      suppressInventoryHandler = false
      return streak
    }
    suppressInventoryHandler = false
    return null
  } catch (err) {
    console.log(`   ⚠️ Could not parse streak via DOM: ${err.message}`)
    suppressInventoryHandler = false
    return null
  }
}



/**
 * Handle the level-up pop-overlay that appears after a fight where the
 * character gains a level.  If the overlay is visible, allocate one stat
 * point (click the first "+" button) then wait for the overlay to dismiss.
 * Returns true if the overlay was handled.
 */
async function handleLevelUpOverlay(page) {
  const levelUpOverlay = page.locator('.level-up-pop-overlay')
  const overlayVisible = await levelUpOverlay.isVisible({ timeout: 2000 }).catch(() => false)
  if (!overlayVisible) return false

  console.log('   ⬆️ Level-up overlay detected, allocating stat point...')

  const statAddBtn = page.locator('.stat-add-btn').first()
  if (await statAddBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await statAddBtn.click()
    await page.waitForTimeout(300)
  } else {
    console.log('   ⚠️ Stat add button not found on level-up overlay')
  }

  // Wait for the overlay to be dismissed
  await page.waitForSelector('.level-up-pop-overlay', { state: 'hidden', timeout: 5000 }).catch(() => {
    console.log('   ⚠️ Level-up overlay did not disappear within 5s, continuing')
  })

  await page.waitForTimeout(300)
  return true
}

/**
 * Simulate a short human-like delay between actions (300-800ms).
 */
async function humanDelay(page) {
  const ms = 300 + Math.floor(Math.random() * 500)
  await page.waitForTimeout(ms)
}

/**
 * Map internal MonsterId to display name.
 */
const MONSTER_DISPLAY_NAMES = {
  goblin: 'Goblin',
  ogre: 'Ogre',
  wraith: 'Wraith',
  slime: 'Slime',
  wolf: 'Wolf',
  skeleton: 'Skeleton',
  chimera: 'Chimera',
  dragon_spawn: 'Dragon Spawn',
}

/**
 * Capture monster name from the combat DOM during the fight
 * (before the result screen).  Tries multiple selectors in priority order:
 *   1. `.encounter-name` — PvE intro phase ("A wild Goblin appears!")
 *   2. `.vs-fighter.vs-right .vs-fighter-name` — VS phase (right side = opponent)
 *   3. `.fighter-side.right .fighter-name-small` — active combat phase
 * Returns the monster name or null.
 */
async function captureMonsterNameDuringCombat(page) {
  const selectors = [
    '.encounter-name',
    '.vs-fighter.vs-right .vs-fighter-name, .vs-right .vs-fighter-name',
    '.fighter-side.right .fighter-name-small',
  ]
  for (const selector of selectors) {
    try {
      const el = page.locator(selector).first()
      if (await el.isVisible({ timeout: 300 }).catch(() => false)) {
        const text = ((await el.textContent().catch(() => '')) || '').trim()
        if (text && text.length >= 2 && text.length < 40) {
          return text
        }
      }
    } catch {
      // continue to next selector
    }
  }
  return null
}

/**
 * Parse monster name from the fight result screen.
 * Priority:
 *   1. `.result-sub` element (CombatView — result text e.g. "Victory over Goblin")
 *   2. Body text "Victory over / Defeated by / Stalemate vs" pattern
 *   3. Idle PvE result screen — `.idle-monster-slot[data-monster]` in phase-result
 * Returns the monster name or null.
 */
async function parseMonsterNameFromResult(page) {
  try {
    // Check .result-sub element first (CombatView result screen — all match types)
    const resultSub = page.locator('.result-sub').first()
    if (await resultSub.isVisible({ timeout: 1000 }).catch(() => false)) {
      const text = ((await resultSub.textContent().catch(() => '')) || '').trim()
      const match = text.match(/^(?:Victory over|Defeated by|Stalemate vs)\s+(.+)$/i)
      if (match) {
        const name = match[1].trim()
        if (name) return name
      }
    }

    // Fallback: parse from body text (any result type)
    const bodyText = await page.locator('body').innerText().catch(() => '')
    const bodyMatch = bodyText.match(/(?:Victory over|Defeated by|Stalemate vs)\s+(.+?)(?:\n|$)/i)
    if (bodyMatch) {
      const name = bodyMatch[1].trim()
      if (name && name.length < 40) return name
    }

    // Fallback: idle PvE result screen — monster slot in phase-result with data-monster attribute
    const monsterSlot = page.locator('.idle-monster-slot.phase-result').first()
    if (await monsterSlot.isVisible({ timeout: 500 }).catch(() => false)) {
      const monsterId = await monsterSlot.getAttribute('data-monster').catch(() => null)
      if (monsterId && MONSTER_DISPLAY_NAMES[monsterId]) {
        return MONSTER_DISPLAY_NAMES[monsterId]
      }
      if (monsterId && monsterId.length < 30) {
        // Fallback: capitalize first letter, replace underscores
        return monsterId.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
      }
    }

    return null
  } catch {
    return null
  }
}

/**
 * Capture the raid boss status from the arena ActionPanel DOM.
 * The boss HP strip (`.boss-hp-name` / `.boss-hp-num`) lives on the dedicated
 * boss screen. For locked bosses we fall back to the canonical boss name and
 * null HP values.
 */
async function captureBossStatus(page) {
  try {
    const nameEl = page.locator('.boss-hp-name').first()
    const hpEl = page.locator('.boss-hp-num').first()
    const nameVisible = await nameEl.isVisible({ timeout: 500 }).catch(() => false)
    const hpVisible = await hpEl.isVisible({ timeout: 500 }).catch(() => false)
    let bossName = nameVisible ? ((await nameEl.textContent().catch(() => '')) || '').trim() : null
    let bossLevel = null
    if (bossName) {
      const lvlMatch = bossName.match(/LVL\s*(\d+)/i)
      bossLevel = lvlMatch ? parseInt(lvlMatch[1], 10) : null
    } else {
      bossName = BOSS_NAME
    }
    let bossHp = null
    let bossMaxHp = null
    if (hpVisible) {
      const hpText = ((await hpEl.textContent().catch(() => '')) || '').trim()
      const hpMatch = hpText.match(/(\d+)\s*\/\s*(\d+)/)
      if (hpMatch) {
        bossHp = parseInt(hpMatch[1], 10)
        bossMaxHp = parseInt(hpMatch[2], 10)
      }
    }
    let bossAttunementPct = null
    const attunementText = [
      await page.locator('.boss-hp-meta').first().textContent().catch(() => ''),
      await page.locator('.boss-hp-strip').first().textContent().catch(() => ''),
    ].filter(Boolean).join(' ')
    const attunementMatch = attunementText.match(/ATTUNEMENT\s*\+?\s*(\d+(?:[.,]\d+)?)\s*%/i)
    if (attunementMatch) {
      const parsed = parseFloat(attunementMatch[1].replace(',', '.'))
      bossAttunementPct = Number.isFinite(parsed) ? parsed : null
    }
    return {
      boss_name: bossName,
      boss_level: bossLevel,
      boss_hp: bossHp,
      boss_max_hp: bossMaxHp,
      boss_attunement_pct: bossAttunementPct,
    }
  } catch {
    return { boss_name: BOSS_NAME, boss_level: null, boss_hp: null, boss_max_hp: null, boss_attunement_pct: null }
  }
}

/**
 * Launch a real raid boss fight (character reached the boss gate, LVL 30+).
 * Clicks FIGHT, waits for the result, and returns a fight record tagged
 * `fight_type: 'boss'` (logged in pve_data for the boss analysis).
 * Returns null if the fight could not be started or timed out.
 */
async function captureBossFight(page, runKey, fightNumber, levelBeforeFight = null) {
  console.log(`   ⚔️ BOSS Fight ${fightNumber} (boss unlocked — LVL ${BOSS_UNLOCK_LEVEL}+)...`)
  const fightBtn = page.locator('button.primary-btn.giant-btn').first()
  const fightStart = Date.now()

  let clicked = false
  for (let attempt = 0; attempt < 3; attempt++) {
    clicked = await fightBtn.click({ timeout: 3000 }).then(() => true).catch(() => false)
    if (clicked) break
    console.log(`   BOSS FIGHT click blocked (attempt ${attempt + 1}), retrying with force click...`)
    clicked = await fightBtn.click({ force: true, timeout: 3000 }).then(() => true).catch(() => false)
    if (clicked) break
  }
  if (!clicked) {
    console.log('   BOSS FIGHT button could not be clicked')
    return null
  }

  await sleep(1000)

  const maxRetries = 3
  const baseTimeout = Math.floor(config.fightTimeout * 0.5)
  let resultDetected = false
  for (let retry = 0; retry < maxRetries; retry++) {
    if (retry > 0) {
      await sleep(Math.min(1000 * Math.pow(2, retry - 1), 8000))
    }
    const timeout = retry < maxRetries - 1 ? baseTimeout : config.fightTimeout - baseTimeout * (maxRetries - 1)
    try {
      await page.waitForFunction(
        () => {
          const text = document.body?.innerText || ''
          return text.includes('VICTORY') || text.includes('DEFEAT') || text.includes('DRAW')
        },
        { timeout }
      )
      resultDetected = true
      break
    } catch {
      if (retry < maxRetries - 1) {
        console.log(`   ⚠️ Boss result not yet available after attempt ${retry + 1}`)
      }
    }
  }

  if (!resultDetected) {
    console.log(`   Boss result not detected after ${config.fightTimeout}ms timeout (${maxRetries} retries)`)
    await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-boss-${fightNumber}-timeout.png`) })
    return null
  }

  const fightDuration = Date.now() - fightStart
  const pageText = await page.locator('body').innerText()
  const isVictory = pageText.includes('VICTORY')
  const isDefeat = pageText.includes('DEFEAT')
  const xpGained = await readResultXpGained(page)

  console.log(`   Boss result: ${isVictory ? '✅ VICTORY' : isDefeat ? '❌ DEFEAT' : '🤝 DRAW'} (${fightDuration}ms)`)

  await page.screenshot({
    path: join(SCREENSHOTS_DIR, `${runKey}-boss-${fightNumber}-${isVictory ? 'win' : 'loss'}.png`),
  })

  const continueBtn = page.locator('button:has-text("CONTINUE"), button:has-text("CLOSE"), button:has-text("OK")').first()
  if (await continueBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await continueBtn.click()
    await page.waitForTimeout(1500)
  }

  const bossStatus = await captureBossStatus(page)

  return {
    result: isVictory ? 'victory' : isDefeat ? 'defeat' : 'draw',
    xp: xpGained,
    fight_duration_ms: fightDuration,
    max_hp: null,
    fight_type: 'boss',
    monster_name: bossStatus.boss_name || BOSS_NAME,
    boss_hp_left: bossStatus.boss_hp,
    boss_max_hp: bossStatus.boss_max_hp,
    boss_attunement_pct: bossStatus.boss_attunement_pct,
    level_before_fight: levelBeforeFight ?? null,
  }
}

async function captureUiFeatureChecks(page, runRecord) {
  const checks = {
    arena_tabs: { pve: false, pvp: false, boss: false },
    boss_ui: null,
    biome_ui: null,
    idle_rates: null,
  }

  try {
    const tabs = page.locator('.arena-bottom-tabs [role="tab"]')
    const count = await tabs.count().catch(() => 0)
    for (let i = 0; i < count; i++) {
      const text = ((await tabs.nth(i).innerText().catch(() => '')) || '').toUpperCase()
      if (text.includes('PVE')) checks.arena_tabs.pve = true
      if (text.includes('PVP')) checks.arena_tabs.pvp = true
      if (text.includes('BOSS')) checks.arena_tabs.boss = true
    }
  } catch (err) {
    runRecord.errors.push(`UI tabs check: ${err.message}`)
  }

  // Boss UI: select boss tab, inspect boss selector / lock / interaction
  try {
    if (checks.arena_tabs.boss) {
      await toggleBossTab(page)
      await page.waitForTimeout(500)
      const bossSelect = page.locator('.boss-select')
      const visible = await bossSelect.isVisible({ timeout: 1500 }).catch(() => false)
      if (visible) {
        const readBossCards = async () => {
          const cards = bossSelect.locator('.boss-select-card')
          const cardCount = await cards.count().catch(() => 0)
          const cardData = []
          for (let i = 0; i < cardCount; i++) {
            const card = cards.nth(i)
            const name = ((await card.locator('.boss-select-name').innerText().catch(() => '')) || '').trim()
            const sub = ((await card.locator('.boss-select-sub').innerText().catch(() => '')) || '').trim()
            const locked = await card.evaluate(el => el.classList.contains('locked')).catch(() => false)
            const selected = await card.evaluate(el => el.classList.contains('active')).catch(() => false)
            cardData.push({ name, sub, locked, selected })
          }
          return cardData
        }
        let cardData = await readBossCards()
        let interaction = null
        const voidCard = bossSelect.locator('.boss-select-card').filter({ hasText: 'VOID TITAN' }).first()
        const stoneCard = bossSelect.locator('.boss-select-card').filter({ hasText: 'STONE' }).first()
        const frostCard = bossSelect.locator('.boss-select-card').filter({ hasText: 'FROSTPEAK' }).first()
        const stoneLocked = await stoneCard.evaluate(el => el.classList.contains('locked')).catch(() => false)
        const frostLocked = await frostCard.evaluate(el => el.classList.contains('locked')).catch(() => false)
        if (await voidCard.isVisible().catch(() => false)) {
          await voidCard.click({ timeout: 2000 }).catch(() => {})
          await page.waitForTimeout(350)
          const afterVoid = await readBossCards()
          interaction = {
            selected_void_titan: afterVoid.some(c => c.name.includes('VOID') && c.selected),
            stone_locked: stoneLocked,
            frostpeak_locked: frostLocked,
          }
          if (!stoneLocked && await stoneCard.isVisible().catch(() => false)) {
            await stoneCard.click({ timeout: 2000 }).catch(() => {})
            await page.waitForTimeout(350)
            const afterStone = await readBossCards()
            interaction.selected_stone_colossus = afterStone.some(c => c.name.includes('STONE') && c.selected)
          }
          if (!frostLocked && await frostCard.isVisible().catch(() => false)) {
            await frostCard.click({ timeout: 2000 }).catch(() => {})
            await page.waitForTimeout(350)
            const afterFrost = await readBossCards()
            interaction.selected_frostpeak = afterFrost.some(c => c.name.includes('FROST') && c.selected)
          }
          await voidCard.click({ timeout: 2000 }).catch(() => {})
          await page.waitForTimeout(250)
          cardData = await readBossCards()
        }
        checks.boss_ui = { visible: true, cards: cardData, interaction }
      } else {
        const cta = ((await page.locator('.boss-screen .primary-btn, .boss-screen button.primary-btn').first().innerText().catch(() => '')) || '').trim()
        checks.boss_ui = { visible: false, cta }
      }
    }
  } catch (err) {
    runRecord.errors.push(`UI boss check: ${err.message}`)
  }

  // PVE biome selector + gains/min + interaction
  try {
    const pveOk = checks.arena_tabs.pve ? await togglePveMode(page, true) : true
    if (pveOk) await page.waitForTimeout(500)
    const biomeSelector = page.locator('.biome-selector')
    const biomeVisible = await biomeSelector.isVisible({ timeout: 1500 }).catch(() => false)
    if (biomeVisible) {
      const readBiomeOptions = async () => {
        const options = biomeSelector.locator('.biome-option')
        const optCount = await options.count().catch(() => 0)
        const biomeData = []
        for (let i = 0; i < optCount; i++) {
          const opt = options.nth(i)
          const name = ((await opt.locator('.biome-option-name').innerText().catch(() => '')) || '').trim()
          const mult = ((await opt.locator('.biome-option-mult').innerText().catch(() => '')) || '').trim()
          const locked = await opt.isDisabled().catch(() => false)
          const selected = (await opt.getAttribute('aria-checked').catch(() => 'false')) === 'true'
          biomeData.push({ name, mult, locked, selected })
        }
        return biomeData
      }
      const readRates = async () => {
        const essenceRate = ((await page.locator('.eff-rate.eff-essence strong').first().innerText().catch(() => '')) || '').trim()
        const xpRate = ((await page.locator('.eff-rate.eff-xp strong').first().innerText().catch(() => '')) || '').trim()
        return { essence_per_min: essenceRate || null, xp_per_min: xpRate || null }
      }

      let biomeData = await readBiomeOptions()
      let interaction = null
      const unlocked = biomeData.filter(b => !b.locked)
      const active = biomeData.find(b => b.selected)
      const alternative = unlocked.find(b => !b.selected)
      if (alternative && active) {
        const altBtn = biomeSelector.locator('.biome-option').filter({ hasText: alternative.name }).first()
        await altBtn.click({ timeout: 2000 }).catch(() => {})
        await page.waitForTimeout(700)
        const after = await readBiomeOptions()
        const ratesAfter = await readRates()
        interaction = {
          switched_to: alternative.name,
          switch_ok: after.some(b => b.name === alternative.name && b.selected),
          rates_after_switch: ratesAfter,
        }
        // restore original active biome
        const activeBtn = biomeSelector.locator('.biome-option').filter({ hasText: active.name }).first()
        await activeBtn.click({ timeout: 2000 }).catch(() => {})
        await page.waitForTimeout(500)
        biomeData = await readBiomeOptions()
      }

      const bonus = ((await biomeSelector.locator('.biome-selector-bonus').innerText().catch(() => '')) || '').trim()
      checks.biome_ui = { visible: true, bonus, options: biomeData, interaction }
    }

    const essenceRate = ((await page.locator('.eff-rate.eff-essence strong').first().innerText().catch(() => '')) || '').trim()
    const xpRate = ((await page.locator('.eff-rate.eff-xp strong').first().innerText().catch(() => '')) || '').trim()
    if (essenceRate || xpRate) {
      checks.idle_rates = { essence_per_min: essenceRate || null, xp_per_min: xpRate || null }
    }
  } catch (err) {
    runRecord.errors.push(`UI biome check: ${err.message}`)
  }

  runRecord.ui_feature_checks = checks
  console.log(`   🧪 UI checks: tabs PVE=${checks.arena_tabs.pve} PVP=${checks.arena_tabs.pvp} BOSS=${checks.arena_tabs.boss}, biome=${checks.biome_ui?.visible ?? false}, boss=${checks.boss_ui ? 'yes' : 'no'}, rates=${checks.idle_rates ? 'yes' : 'no'}`)
  return checks
}

async function runFightSequence(page, runKey, runRecord, startLevel = null, fightBudget = config.fightsPerRun) {
  let recreatedForExhaustion = false
  let currentLevel = startLevel ?? runRecord.initial_level
  let pvpSinceLastPve = runRecord.pvp_since_last_pve ?? 0
  let pveLockedRecoveries = 0
  const forcedPvpIndexes = new Set()
  let attemptBudget = fightBudget

  for (let i = 0; i < attemptBudget; i++) {
    await humanDelay(page)

    // Global time budget guard: stop the fight sequence cleanly if exceeded
    if (timeBudgetExceeded()) {
      console.log(`   ⏰ Time budget exceeded (${timeBudgetRemainingMs()}ms remaining), stopping fight sequence early`)
      break
    }

    const forcedPvp = forcedPvpIndexes.has(i)
    const fightType = decideFightTypeForIndex({
      forcedPvp,
      pvpSinceLastPve,
      pveRatio: config.pveRatio,
      pveOnly: config.pveOnly,
      characterLevel: currentLevel,
      pvpUnlockLevel: config.pvpUnlockLevel,
    })
    const isPve = fightType.type === 'pve'
    pvpSinceLastPve = fightType.pvpSinceLastPve
    runRecord.pvp_since_last_pve = pvpSinceLastPve

    // Toggle to PvE mode if needed
    if (isPve) {
      const toggled = await togglePveMode(page, true)
      if (!toggled) {
        console.log('   ⚠️ Could not toggle PvE mode, falling back to PvP')
        pvpSinceLastPve = pvpSinceLastPve // keep counter as-is (pve attempt didn't consume)
        // Re-evaluate as PvP
      } else {
        await page.waitForTimeout(600)
      }
    }

    let arenaStatus = await readArenaStatus(page)
    const fightsAvailable = arenaStatus.fightsAvailable
    const isResting = arenaStatus.isResting
    runRecord.arena_status = buildArenaStatusRecord(arenaStatus)

    // PvE est désormais un mode idle pur (plus de bouton de combat). Le raid
    // boss vit dans son propre onglet : on y bascule quand le niveau le permet,
    // sinon on retombe sur le PvP pour cette manche.
    if (isPve && !arenaStatus.fightButtonVisible) {
      const levelNow = currentLevel ?? parseLevelFromText(await readBodyText(page))
      if (levelNow !== null && levelNow >= BOSS_UNLOCK_LEVEL && await toggleBossTab(page)) {
        await page.waitForTimeout(500)
        arenaStatus = await readArenaStatus(page)
        runRecord.arena_status = buildArenaStatusRecord(arenaStatus)
        if (arenaStatus.fightButtonLabel.includes('ATTACK BOSS')) {
          runRecord.pve_data.pve_shifted = true
          const bossFight = await captureBossFight(page, runKey, i + 1, levelNow)
          await togglePveMode(page, false).catch(() => {})
          if (bossFight) {
            runRecord.fights.push(bossFight)
            const postBossLevel = parseLevelFromText(await page.locator('body').innerText().catch(() => ''))
            if (postBossLevel !== null) currentLevel = postBossLevel
          }
          continue
        }
      }

      console.log('   PvE is idle-only — falling back to PvP for this fight')
      await togglePveMode(page, false).catch(() => {})
      forcedPvpIndexes.add(i)
      i--
      continue
    }

    if (isAutoModeArenaStatus(arenaStatus)) {
      const reason = classifyArenaSkipReason({
        fightsAvailable,
        fightButtonLabel: arenaStatus.fightButtonLabel,
      })
      console.log(`   ⚠️ AUTO MODE is still enabled — skipping fight (${reason})`)
      if (isPve) await togglePveMode(page, false).catch(() => {})
      if (!runRecord.skipped_fights) runRecord.skipped_fights = []
      runRecord.skipped_fights.push({ index: i + 1, reason })
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-auto-mode.png`) }).catch(() => {})
      break
    }

    if (fightsAvailable !== null) {
      attemptBudget = Math.min(attemptBudget, i + capFightAttempts(fightBudget, fightsAvailable))
    }

    if (shouldSkipForEnergy(fightsAvailable) && !arenaStatus.isPveLocked) {
      console.log('   No battle energy available for current fighter')
      if (!recreatedForExhaustion) {
        if (isPve) await togglePveMode(page, false)
        await maybeReplaceExhaustedCharacter(page, runKey, runRecord, 'exhausted-energy')
        recreatedForExhaustion = true
        attemptBudget = fightBudget
        i = -1
        continue
      }
      if (isPve) await togglePveMode(page, false)
      if (!runRecord.skipped_fights) runRecord.skipped_fights = []
      runRecord.skipped_fights.push({ index: i + 1, reason: 'no_energy' })
      break
    }

    if (arenaStatus.isSearching) {
      console.log('   Fight button shows SEARCHING..., waiting for matchmaking to settle')
      let searchResolved = false
      for (let retry = 0; retry < 2; retry++) {
        await sleep(3000)
        const recheck = await readArenaStatus(page)
        runRecord.arena_status = buildArenaStatusRecord(recheck)
        if (!recheck.isSearching) {
          arenaStatus = recheck
          searchResolved = true
          break
        }
      }
      if (!searchResolved) {
        console.log('   SEARCHING... persisted after 2 retries, treating CTA as unavailable')
      }
    }

    if (arenaStatus.isPveLocked && pveLockedRecoveries < fightBudget) {
      pveLockedRecoveries++
      const bossLockedLevel = arenaStatus.bossLockedLevel ?? BOSS_UNLOCK_LEVEL

      // Option A (#705): PvE mode now maps to the raid boss fight, locked until LVL 30.
      // Record the run as a PvE-observation so the analysis knows monster PvE has
      // shifted to the boss — instead of silently falling back to PvP.
      if (!runRecord.pve_data.pve_shifted) {
        const bossStatus = await captureBossStatus(page)
        runRecord.pve_data.pve_shifted = true
        runRecord.pve_data.boss_locked_level = bossLockedLevel
        runRecord.pve_data.boss_name = bossStatus?.boss_name || BOSS_NAME
        runRecord.pve_data.boss_level = bossStatus?.boss_level ?? null
        runRecord.pve_data.boss_hp = bossStatus?.boss_hp ?? null
        runRecord.pve_data.boss_max_hp = bossStatus?.boss_max_hp ?? null
        console.log(`   PvE boss locked (LOCKED LVL ${bossLockedLevel}) — recorded PvE-observation (pve_shifted=true)`)
      }

      // Option B (#705): the character reached the boss gate — launch a real boss fight.
      if (!config.pveOnly && currentLevel !== null && currentLevel >= bossLockedLevel) {
        const bossFight = await captureBossFight(page, runKey, i + 1, currentLevel)
        await togglePveMode(page, false).catch(() => {})
        if (bossFight) {
          runRecord.fights.push(bossFight)
          const postBossLevel = parseLevelFromText(await page.locator('body').innerText().catch(() => ''))
          if (postBossLevel !== null) currentLevel = postBossLevel
          continue
        }
      }

      if (!config.pveOnly) {
        if (forcedPvpIndexes.has(i)) {
          console.log(`   ⚠️ Arena still PvE-locked after PvP fallback — abandoning index ${i + 1} instead of attacking (#1178)`)
          if (!runRecord.skipped_fights) runRecord.skipped_fights = []
          runRecord.skipped_fights.push({ index: i + 1, reason: 'pve_locked' })
          await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-pve-locked.png`) }).catch(() => {})
          break
        }

        console.log('   PvE boss locked — falling back to PvP for this fight')
        await togglePveMode(page, false)
        await page.waitForTimeout(600)
        const pvpStatus = await readArenaStatus(page)
        runRecord.arena_status = buildArenaStatusRecord(pvpStatus)
        if (pvpStatus.isPveLocked) {
          console.log('   ⚠️ PvP fallback did not clear the locked boss — skipping this fight instead of attacking (#1178)')
          if (!runRecord.skipped_fights) runRecord.skipped_fights = []
          runRecord.skipped_fights.push({ index: i + 1, reason: 'pve_locked' })
          await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-pve-locked.png`) }).catch(() => {})
          break
        }
        forcedPvpIndexes.add(i)
        i--
        continue
      }

      console.log('   PvE boss locked and pveOnly mode — stopping fight sequence (no PvE fights available)')
      break
    }

    if (isPve && arenaStatus.fightButtonLabel.includes('ATTACK BOSS')) {
      runRecord.pve_data.pve_shifted = true
      const bossFight = await captureBossFight(page, runKey, i + 1, currentLevel)
      await togglePveMode(page, false).catch(() => {})
      if (bossFight) {
        runRecord.fights.push(bossFight)
        const postBossLevel = parseLevelFromText(await page.locator('body').innerText().catch(() => ''))
        if (postBossLevel !== null) currentLevel = postBossLevel
      }
      continue
    }

    if (isResting || !arenaStatus.fightButtonEnabled) {
      console.log(`   Fight CTA not available (label=${arenaStatus.fightButtonLabel || 'no label'}, enabled=${arenaStatus.fightButtonEnabled})`)
      if (!isResting) {
        let recovered = false
        for (let retry = 0; retry < 2; retry++) {
          console.log(`   Reloading arena to retry fight CTA (attempt ${retry + 1}/2)...`)
          const arenaLoadMs = await retryArenaReload(page)
          if (arenaLoadMs !== null) {
            runRecord.load_times_ms.arena_reload = arenaLoadMs
          }
          const recheck = await readArenaStatus(page)
          runRecord.arena_status = buildArenaStatusRecord(recheck)
          if (
            !recheck.isResting &&
            recheck.fightButtonEnabled &&
            recheck.fightsAvailable !== null &&
            recheck.fightsAvailable > 0
          ) {
            console.log('   Fight CTA available after reload ✅')
            recovered = true
            break
          }
        }
        if (recovered) {
          i--
          continue
        }
      }
      if (!recreatedForExhaustion) {
        if (isPve) await togglePveMode(page, false)
        await maybeReplaceExhaustedCharacter(page, runKey, runRecord, 'missing-fight-cta')
        recreatedForExhaustion = true
        i = -1
        continue
      }
      if (isPve) await togglePveMode(page, false)
      if (!runRecord.skipped_fights) runRecord.skipped_fights = []
      const skipReason = classifyArenaSkipReason({
        fightsAvailable,
        fightButtonLabel: arenaStatus.fightButtonLabel,
      })
      if (skipReason === 'exhausted') {
        runRecord.skipped_fights.push({ index: i + 1, reason: 'exhausted' })
      } else {
        runRecord.skipped_fights.push({ index: i + 1, reason: skipReason })
      }
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-skip.png`) }).catch(() => {})
      break
    }

    if (!isAttackableArenaStatus(arenaStatus)) {
      const fallbackAttempted = forcedPvpIndexes.has(i)
      if (shouldFallbackToPvpAfterPveCta({ isPve, arenaStatus }) && !fallbackAttempted) {
        console.log(`   ⚠️ PvE CTA visible but not attackable (label=${arenaStatus.fightButtonLabel || 'none'}) — falling back to PvP for this fight (#1418)`)
        await togglePveMode(page, false).catch(() => {})
        forcedPvpIndexes.add(i)
        i--
        continue
      }

      const reason = arenaStatus.isPveLocked ? 'pve_locked' : 'not_attackable'
      console.log(`   ⚠️ Arena CTA not attackable (label=${arenaStatus.fightButtonLabel || 'none'}) — skipping index ${i + 1} (${reason}) (#1178)`)
      if (!runRecord.skipped_fights) runRecord.skipped_fights = []
      runRecord.skipped_fights.push({ index: i + 1, reason })
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-${reason}.png`) }).catch(() => {})
      if (isPve) await togglePveMode(page, false).catch(() => {})
      break
    }

    console.log(`⚔️ ${isPve ? 'PvE' : 'PvP'} Fight ${i + 1}/${fightBudget}...`)

    const fightBtn = page.locator('button.primary-btn.giant-btn').first()
    const fightStart = Date.now()
    const preFightEssence = await parseEssenceBadge(page).catch(() => ({ value: null }))

    // Capture monster name from the combat DOM before the result poll
    let monsterName = null
    let opponentName = null
    if (isPve) {
      monsterName = await captureMonsterNameDuringCombat(page)
      if (monsterName) {
        console.log(`   PvE monster spotted: ${monsterName}`)
      }
    } else {
      opponentName = await captureMonsterNameDuringCombat(page)
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      const clicked = await fightBtn.click({ timeout: 3000 }).then(() => true).catch(() => false)
      if (clicked) break
      console.log(`   FIGHT click blocked (attempt ${attempt + 1}), retrying with force click...`)
      await fightBtn.click({ force: true, timeout: 3000 }).then(() => true).catch(() => false).then((ok) => {
        if (ok) console.log('   Force click succeeded')
      })
    }
    console.log('   Fight started, waiting for result...')

    await sleep(1000)

    let fightStarted = false
    const startGraceDeadline = Date.now() + FIGHT_START_GRACE_MS
    while (Date.now() < startGraceDeadline) {
      const startStatus = await readArenaStatus(page)
      if (didFightStart(startStatus)) {
        fightStarted = true
        break
      }
      await sleep(250)
    }

    if (!fightStarted) {
      console.log(`   ⚠️ Fight did not start within ${FIGHT_START_GRACE_MS}ms of the click — skipping index ${i + 1} (no_start) (#1178)`)
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-no-start.png`) }).catch(() => {})
      if (!runRecord.skipped_fights) runRecord.skipped_fights = []
      runRecord.skipped_fights.push({ index: i + 1, reason: 'no_start' })
      if (isPve) await togglePveMode(page, false).catch(() => {})
      await dismissModals(page).catch(() => {})
      continue
    }

    // If we didn't capture the monster name before the fight, try during
    // the VS/combat phase (the encounter intro is usually gone by now,
    // but the VS right-fighter name or combat name-small may still be visible)
    if (isPve && !monsterName) {
      monsterName = await captureMonsterNameDuringCombat(page)
      if (monsterName) {
        console.log(`   PvE monster from VS/combat: ${monsterName}`)
      }
    }

    const maxRetries = 3
    const baseTimeout = Math.floor(config.fightTimeout * 0.5)
    let resultDetected = false
    let isNoOpponents = false

    for (let retry = 0; retry < maxRetries; retry++) {
      if (retry > 0) {
        const backoff = Math.min(1000 * Math.pow(2, retry - 1), 8000)
        console.log(`   Retry ${retry + 1}/${maxRetries}: backoff ${backoff}ms then polling...`)
        await sleep(backoff)

        const preText = await page.locator('body').innerText().catch(() => '')
        if (preText.includes('No opponents found')) {
          isNoOpponents = true
          break
        }
        if (preText.includes('VICTORY') || preText.includes('DEFEAT') || preText.includes('DRAW')) {
          resultDetected = true
          break
        }
      } else {
        const immediateText = await page.locator('body').innerText().catch(() => '')
        if (immediateText.includes('No opponents found')) {
          isNoOpponents = true
          break
        }
      }

      const timeout = retry < maxRetries - 1 ? baseTimeout : config.fightTimeout - baseTimeout * (maxRetries - 1)
      try {
        await page.waitForFunction(
          () => {
            const text = document.body?.innerText || ''
            return text.includes('VICTORY') || text.includes('DEFEAT') || text.includes('DRAW') || text.includes('No opponents found')
          },
          { timeout }
        )
        const afterText = await page.locator('body').innerText().catch(() => '')
        if (afterText.includes('No opponents found')) {
          isNoOpponents = true
          break
        }
        resultDetected = true
        break
      } catch {
        const catchText = await page.locator('body').innerText().catch(() => '')
        if (catchText.includes('No opponents found')) {
          isNoOpponents = true
          break
        }
        if (retry < maxRetries - 1) {
          console.log(`   ⚠️ Fight result not yet available after attempt ${retry + 1}`)
        }
      }
    }

    if (isNoOpponents) {
      console.log('   ⏭️ No opponents found — skipping fight (no_opponents)')
      if (!runRecord.skipped_fights) runRecord.skipped_fights = []
      runRecord.skipped_fights.push({ index: i + 1, reason: 'no_opponents' })
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-skip.png`) }).catch(() => {})
      const closeBtn = page.locator('button:has-text("OK"), button:has-text("CLOSE"), button:has-text("CONTINUE")').first()
      if (await closeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await closeBtn.click().catch(() => {})
        await page.waitForTimeout(500)
      } else {
        await dismissModals(page).catch(() => {})
      }
      if (isPve) await togglePveMode(page, false).catch(() => {})
      continue
    }

    if (!resultDetected) {
      console.log(`   Fight result not detected after ${config.fightTimeout}ms timeout (${maxRetries} retries), taking screenshot`)
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-timeout.png`) })
      runRecord.errors.push(`Fight ${i + 1}: timeout waiting for result (${config.fightTimeout}ms, ${maxRetries} retries)`)

      const timeoutArenaStatus = await readArenaStatus(page)
      runRecord.arena_status = buildArenaStatusRecord(timeoutArenaStatus)
      if (
        i === 0 &&
        runRecord.fights.length === 0 &&
        !recreatedForExhaustion &&
        (
          timeoutArenaStatus.isResting ||
          (timeoutArenaStatus.fightsAvailable !== null && timeoutArenaStatus.fightsAvailable <= 0) ||
          !timeoutArenaStatus.fightButtonEnabled
        )
      ) {
        if (isPve) await togglePveMode(page, false)
        await maybeReplaceExhaustedCharacter(page, runKey, runRecord, 'timeout-on-exhausted-fighter')
        recreatedForExhaustion = true
        i = -1
        continue
      }

      await page.evaluate(() => { window.location.href = window.location.origin }).catch(() => {})
      await page.waitForURL('**', { timeout: 15000 }).catch(() => {})
      await page.waitForTimeout(3000)
      if (isPve) await togglePveMode(page, false)
      continue
    }

    const fightDuration = Date.now() - fightStart

    const pageText = await page.locator('body').innerText()
    const isVictory = pageText.includes('VICTORY')
    const isDefeat = pageText.includes('DEFEAT')

    const xpGained = await readResultXpGained(page)

    // Fallback: try parsing the opponent name from the result screen if not already captured
    const resultOpponentName = await parseMonsterNameFromResult(page)
    if (isPve) {
      if (!monsterName && resultOpponentName) {
        monsterName = resultOpponentName
        console.log(`   PvE monster from result: ${monsterName}`)
      }
    } else if (resultOpponentName) {
      opponentName = resultOpponentName
    }

    const isTrainingFight = !isPve && isTrainingOpponentName(opponentName)
    if (isTrainingFight) {
      console.log('   🎓 Training bot fight detected (training: true)')
    }

    console.log(`   Result: ${isVictory ? '✅ VICTORY' : isDefeat ? '❌ DEFEAT' : '🤝 DRAW'} (${fightDuration}ms) [${isPve ? 'PVE' : 'PVP'}]${isPve && monsterName ? ` vs ${monsterName}` : ''}${isTrainingFight ? ' vs TRAINING BOT' : ''}`)

    // PvE XP modifier constant (must match GAME_RULES.PVE.XP_MODIFIER in gameRules.ts, currently 2.0)
    const PVE_XP_MODIFIER = 2.0
    const pveXpBeforeModifier = isPve ? xpGained : null
    const pveXpAfterModifier = isPve && xpGained !== null ? Math.round(xpGained * PVE_XP_MODIFIER) : null

    const thisFightData = {
      result: isVictory ? 'victory' : isDefeat ? 'defeat' : 'draw',
      xp: xpGained,
      fight_duration_ms: fightDuration,
      max_hp: null,
      fight_type: isPve ? 'pve' : 'pvp',
      monster_name: monsterName,
      level_before_fight: currentLevel,
      ...(isPve ? { xp_before_modifier: pveXpBeforeModifier, xp_after_modifier: pveXpAfterModifier } : {}),
      ...(isTrainingFight ? { training: true } : {}),
    }

    await page.screenshot({
      path: join(SCREENSHOTS_DIR, `${runKey}-fight-${i + 1}-${isVictory ? 'win' : isDefeat ? 'loss' : 'draw'}-${isPve ? 'pve' : 'pvp'}.png`),
    })

    const continueBtn = page.locator('button:has-text("CONTINUE"), button:has-text("CLOSE"), button:has-text("OK")').first()
    if (await continueBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await continueBtn.click()
      await page.waitForTimeout(1500)
    }

    // Handle level-up overlay that may appear after a fight result
    await handleLevelUpOverlay(page)

    thisFightData.max_hp = await parseMaxHp(page)
    console.log(`   max HP after fight: ${thisFightData.max_hp || '(unable to parse)'}`)

    // Capture essence badge after fight
    const postFightEssence = await parseEssenceBadge(page)
    thisFightData.essence_after = postFightEssence.value
    thisFightData.essence_before = preFightEssence?.value ?? null
    if (typeof postFightEssence.value === 'number' && typeof preFightEssence?.value === 'number') {
      thisFightData.essence_gained = Math.round((postFightEssence.value - preFightEssence.value) * 100) / 100
    } else {
      thisFightData.essence_gained = null
    }
    runRecord.essence.per_fight.push(postFightEssence.value)
    if (postFightEssence.badge_visible) {
      console.log(`   Essence after fight: ${postFightEssence.value}${thisFightData.essence_gained !== null ? ` (Δ ${thisFightData.essence_gained})` : ''}`)
    }

    runRecord.fights.push(thisFightData)

    // Track level-up from body text (auto-allocated, no overlay to detect)
    const postFightText = await page.locator('body').innerText().catch(() => '')
    const newLevel = parseLevelFromText(postFightText)
    if (newLevel !== null && currentLevel !== null && newLevel > currentLevel) {
      const levelsGained = newLevel - currentLevel
      runRecord.level_up_events.push({
        fight_number: i + 1,
        fight_type: isPve ? 'pve' : 'pvp',
        levels_gained: levelsGained,
        previous_level: currentLevel,
        new_level: newLevel,
      })
      console.log(`   ⬆️ Level up: ${currentLevel} → ${newLevel} (+${levelsGained} level${levelsGained > 1 ? 's' : ''})`)
      currentLevel = newLevel
    } else if (newLevel !== null) {
      currentLevel = newLevel
    }

    // Toggle back to PvP mode after a PvE fight (skip if PvP is level-gated)
    if (isPve && (currentLevel === null || currentLevel >= config.pvpUnlockLevel)) {
      await togglePveMode(page, false)
      await page.waitForTimeout(500)
    }

    await humanDelay(page)
  }

  runRecord.skipped_summary = aggregateSkipReasons(runRecord.skipped_fights)
  const skipSummaryLine = formatSkipSummary(runRecord.skipped_summary)
  if (skipSummaryLine) {
    console.log(`   📋 Run skip summary — ${skipSummaryLine}`)
  }
}

/**
 * Parse essence value from the forge page or body text.
 */
async function parseEssence(page) {
  try {
    const essenceText = await page.locator('.forge-page-essence-value, .forge-essence-value').textContent().catch(() => '')
    if (essenceText) {
      const val = parseInt(essenceText.trim(), 10)
      if (!isNaN(val)) return val
    }
    const bodyText = await page.locator('body').innerText().catch(() => '')
    const match = bodyText.match(/ESSENCE\s*[:\-]?\s*(\d+)/i)
    if (match) return parseInt(match[1], 10)
    return null
  } catch {
    return null
  }
}

/**
 * Parse item count from forge tab text.
 */
async function parseInventoryItemCount(page) {
  try {
    const bodyText = await page.locator('body').innerText().catch(() => '')
    const match = bodyText.match(/(\d+)\s*ITEM/i)
    if (match) return parseInt(match[1], 10)
    return null
  } catch {
    return null
  }
}

/**
 * Navigate to the forge page via the arena header button.
 */
async function navigateToForge(page) {
  const forgeBtn = page.locator('button[aria-label="Forge"]')
  if (!(await forgeBtn.isVisible({ timeout: 3000 }).catch(() => false))) {
    console.log('   Forge button not found in arena header')
    return false
  }
  await forgeBtn.click()
  try {
    await page.waitForURL('**/forge', { timeout: 8000 })
    await page.waitForTimeout(1000)
    return true
  } catch {
    // Fallback: direct navigation
    try {
      await page.goto(new URL('/forge', config.baseUrl).toString(), { waitUntil: 'networkidle', timeout: 10000 })
      return true
    } catch {
      return false
    }
  }
}

/**
 * Navigate back from forge to arena.
 */
async function leaveForge(page) {
  const backBtn = page.locator('button[aria-label="Back to Arena"], .forge-back-btn')
  if (await backBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await backBtn.click()
    await page.waitForTimeout(1500)
    return true
  }
  // Fallback: navigate directly
  try {
    await page.goto(config.baseUrl, { waitUntil: 'networkidle', timeout: 10000 })
    await page.waitForTimeout(1000)
    return true
  } catch {
    return false
  }
}

/**
 * Navigate to the Shop tab inside the Inventory modal, read offers, and attempt
 * the rotating eligible one.
 * Returns an object with shop stats or null if inaccessible.
 * @param {import('playwright').Page} page
 * @param {string} runKey
 * @param {number|null} [characterLevel] - Current character level for gate checks
 * @param {{name: string, essence_budget: number}|null} [cohort] - Cohorte QA du run (#1230) : plafonne la dépense d'une offre
 */
async function testShopSystem(page, runKey, characterLevel = null, cohort = null) {
  console.log('🏪 Testing shop system...')

  // Check level gate
  if (characterLevel !== null && characterLevel < config.shopUnlockLevel) {
    console.log(`   ⏭️ Shop locked until LVL ${config.shopUnlockLevel} (current: ${characterLevel}), skipping`)
    return createSkippedShopResult(`shop requires LVL ${config.shopUnlockLevel}`)
  }

  const essenceBudget = cohort?.essence_budget ?? null

  const shopResult = {
    visited: false,
    offers_count: 0,
    purchased: false,
    offer_type: null,
    item_rarity: null,
    cost: null,
    essence_before: null,
    essence_after: null,
    skipped: false,
    skip_reason: null,
    shop_data: {
      offers: [],
      purchased_offer: null,
      essence_after_purchase: null,
      essence_budget: essenceBudget,
      budget_limited: false,
      budget_blocked_price: null,
      attempted_index: null,
      blocked_at_price: null,
    },
  }

  // The shop is a tab inside the Inventory modal (InventoryPanel.tsx), not a
  // Forge tab anymore. The .inventory-overlay locator handler dismisses the
  // overlay on EVERY Playwright action while it is visible — suppress it for the
  // whole read and re-arm it on every exit path (#710).
  suppressInventoryHandler = true

  // If the inventory overlay is already open (leftover from a previous step),
  // skip the button click — the panel is already visible.
  const alreadyOpen = await page.locator('.inventory-overlay').first().isVisible({ timeout: 1000 }).catch(() => false)

  if (!alreadyOpen) {
    const invBtn = page.locator('button[aria-label="Inventory"], button[title="Inventory"], button.icon-btn.inventory-btn').first()
    if (!(await invBtn.isVisible({ timeout: 3000 }).catch(() => false))) {
      console.log('   ⚠️ Inventory button not found in arena header')
      suppressInventoryHandler = false
      return shopResult
    }
    await invBtn.click()
    console.log('   Opened inventory modal, waiting for panel...')
    await page.waitForTimeout(800)
  } else {
    console.log('   Inventory overlay already open, skipping button click')
  }

  // Wait for the inventory tabs to be visible (modal fully open)
  try {
    await page.locator('.inventory-tabs').waitFor({ state: 'visible', timeout: 3000 })
  } catch {
    console.log('   ⚠️ Inventory panel did not open')
    suppressInventoryHandler = false
    return shopResult
  }

  // Click Shop tab
  const shopTab = page.locator('button[role="tab"]:has-text("SHOP"), .inventory-tab:has-text("SHOP")')
  if (await isTabLocked(shopTab)) {
    console.log(`   ⏭️ Shop tab locked (Unlocks at LVL ${config.shopUnlockLevel}), skipping shop test`)
    const closeBtn = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await closeBtn.click()
      await page.waitForTimeout(300)
    }
    suppressInventoryHandler = false
    return createSkippedShopResult(`shop tab locked (unlocks at LVL ${config.shopUnlockLevel})`)
  }
  if (!(await shopTab.isVisible({ timeout: 3000 }).catch(() => false))) {
    console.log('   ⚠️ Shop tab not found in inventory modal')
    const closeBtn = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
    if (await closeBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await closeBtn.click()
      await page.waitForTimeout(300)
    }
    suppressInventoryHandler = false
    return shopResult
  }

  await shopTab.click()
  await page.waitForTimeout(800)
  shopResult.visited = true

  // Count offers
  const offerCards = page.locator('.shop-offer-card')
  shopResult.offers_count = await offerCards.count().catch(() => 0)
  console.log(`   Found ${shopResult.offers_count} shop offers`)

  // Parse individual offers (name, rarity, price) from each card
  const offersArr = []
  for (let i = 0; i < shopResult.offers_count; i++) {
    const card = offerCards.nth(i)
    const label = ((await card.locator('.shop-offer-label').textContent().catch(() => '')) || '').trim()
    const itemName = ((await card.locator('.shop-offer-name').textContent().catch(() => '')) || '').trim()
    const rarity = ((await card.locator('.shop-offer-rarity').textContent().catch(() => '')) || '').trim()
    const priceText = ((await card.locator('.shop-price').textContent().catch(() => '')) || '').trim()
    const priceMatch = priceText.match(/([\d.]+)/)
    const price = priceMatch ? parseInt(priceMatch[1], 10) : null
    const name = itemName || label
    offersArr.push({ name, rarity: rarity || null, price })
    console.log(`   Offer ${i + 1}: ${name} (${rarity || 'lootbox'}) — ${price ?? '?'} 💎`)
  }
  shopResult.shop_data.offers = offersArr

  // Capture essence before
  shopResult.essence_before = await parseEssence(page)
  console.log(`   Essence before: ${shopResult.essence_before ?? '?'}`)

  const cohortIndex = cohort?.name ? config.cohorts.findIndex(c => c.name === cohort.name) : -1
  const dayOfRun = Math.floor(Date.parse(`${runKey}T00:00:00Z`) / 86400000)
  const affordableWithinBudget = []
  for (let i = 0; i < shopResult.offers_count; i++) {
    const price = offersArr[i]?.price ?? null
    const withinBudget = isPurchaseWithinBudget(price, essenceBudget)
    const btn = offerCards.nth(i).locator('.shop-buy-btn:not(.shop-sold-btn):not(:disabled)')
    const affordable = await btn.count().catch(() => 0) > 0
    offersArr[i] = {
      ...offersArr[i],
      affordable,
      within_budget: withinBudget,
      attempted: false,
      purchased: false,
    }
    if (affordable && withinBudget) {
      affordableWithinBudget.push({ index: i, price })
    }
  }
  shopResult.shop_data.offers = offersArr

  const blockedAtPrice = resolveBlockedAtPrice(offersArr, essenceBudget)
  shopResult.shop_data.blocked_at_price = blockedAtPrice

  let purchasedIndex = null
  let purchaseBtn = null
  let attemptedIndex = null
  const budgetBlockedPrice = blockedAtPrice

  if (affordableWithinBudget.length > 0) {
    // Utiliser le helper pur pour garantir une rotation qui couvre tous les price points
    attemptedIndex = pickShopAttemptIndex(offersArr, essenceBudget, dayOfRun, Math.max(0, cohortIndex))

    if (attemptedIndex !== null) {
      offersArr[attemptedIndex].attempted = true
      shopResult.shop_data.attempted_index = attemptedIndex
      purchaseBtn = offerCards.nth(attemptedIndex).locator('.shop-buy-btn:not(.shop-sold-btn):not(:disabled)').first()
      purchasedIndex = attemptedIndex

      // Logger la liste des prix éligibles et l'index retenu
      const eligiblePrices = affordableWithinBudget.map(item => item.price)
      console.log(`   🎯 Rotation shop: day=${dayOfRun} cohort=${cohort?.name ?? '?'}#${cohortIndex} eligible=[${eligiblePrices.join(', ')}] -> offer #${attemptedIndex + 1} (${offersArr[attemptedIndex].price}💎)`)
    }
  }

  if (purchasedIndex !== null && purchaseBtn !== null) {
    try {
      await purchaseBtn.click()
      await page.waitForTimeout(500)

      const confirmBtn = page.locator('button[aria-label="Confirm purchase"], .forge-confirm-ok')
      if (await confirmBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmBtn.click()
        await page.waitForTimeout(2000)

        shopResult.purchased = true
        shopResult.shop_data.purchased_offer = purchasedIndex
        offersArr[purchasedIndex].purchased = true
        shopResult.cost = shopResult.essence_before !== null
          ? shopResult.essence_before - (await parseEssence(page) ?? shopResult.essence_before)
          : null

        console.log(`   ✅ Shop purchase completed (cost: ${shopResult.cost ?? '?'} essence)`)

        const soldLabel = page.locator('.shop-offer-card.shop-sold .shop-offer-rarity')
        if (await soldLabel.isVisible({ timeout: 1000 }).catch(() => false)) {
          shopResult.item_rarity = await soldLabel.textContent().catch(() => null)
          shopResult.item_rarity = shopResult.item_rarity ? shopResult.item_rarity.trim() : null
        }
        shopResult.offer_type = 'item'
      }
    } catch (err) {
      console.log(`   ⚠️ Shop purchase failed: ${err.message}`)
    }
  } else if (budgetBlockedPrice !== null) {
    shopResult.shop_data.budget_limited = true
    shopResult.shop_data.budget_blocked_price = budgetBlockedPrice
    console.log(`   ⏸️ Cohorte ${cohort?.name ?? '?'} : offre abordable la moins chère à ${budgetBlockedPrice} 💎 > budget ${essenceBudget} 💎 — achat non tenté`)
  } else {
    console.log('   No purchasable offers (already bought or insufficient essence)')
  }

  // Persister attempted/purchased après le bloc d'achat
  shopResult.shop_data.offers = offersArr

  // Capture essence after
  shopResult.essence_after = await parseEssence(page)
  shopResult.shop_data.essence_after_purchase = shopResult.essence_after
  console.log(`   Post-shop: essence=${shopResult.essence_after ?? '?'}`)

  await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-08-shop.png`) })

  // Close the inventory modal
  const closeBtn = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
  if (await closeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await closeBtn.click()
    await page.waitForTimeout(500)
  }

  suppressInventoryHandler = false
  console.log('🏪 Shop test complete')
  return shopResult
}

/**
 * Test the forge system: salvage, fusion, and upgrade.
 * Returns an object with forge stats or null if inaccessible.
 * @param {import('playwright').Page} page
 * @param {string} runKey
 * @param {number|null} [characterLevel] - Current character level for gate checks
 * @param {string[]} [equippedItemNames] - Items currently equipped and never salvageable
 */
async function testForgeSystem(page, runKey, characterLevel = null, equippedItemNames = []) {
  console.log('🔨 Testing forge system...')

  // Check level gate
  if (characterLevel !== null && characterLevel < config.forgeUnlockLevel) {
    console.log(`   ⏭️ Forge locked until LVL ${config.forgeUnlockLevel} (current: ${characterLevel}), skipping`)
    return createSkippedForgeResult(`forge requires LVL ${config.forgeUnlockLevel}`)
  }

  const forgeResult = {
    visited: false,
    essence_before: null,
    essence_after_salvage: null,
    essence_after_fusion: null,
    essence_after_upgrade: null,
    items_before: null,
    salvage_attempted: false,
    salvage_succeeded: false,
    fusion_attempted: false,
    fusion_succeeded: false,
    upgrade_attempted: false,
    upgrade_succeeded: false,
    essence_after: null,
    items_after: null,
    salvage_essence_gained: null,
    fusion_cost: null,
    upgrade_cost: null,
    skipped: false,
    skip_reason: null,
  }

  const navigated = await navigateToForge(page)
  if (!navigated) {
    console.log('   ⚠️ Could not navigate to forge page')
    return forgeResult
  }

  forgeResult.visited = true
  await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-06-forge.png`) })

  // Capture essence and item count before forge
  forgeResult.essence_before = await parseEssence(page)
  forgeResult.items_before = await parseInventoryItemCount(page)
  console.log(`   Essence: ${forgeResult.essence_before ?? '?'}, Items: ${forgeResult.items_before ?? '?'}`)

  // ── Attempt Salvage ─────────────────────────────────────────────
  const salvageTarget = await pickSalvageCard(page, equippedItemNames)
  if (salvageTarget.card) {
    forgeResult.salvage_attempted = true
    console.log(`   Salvaging ${salvageTarget.itemName || 'first item'} (${salvageTarget.count} items available)...`)
    try {
      await salvageTarget.card.click({ timeout: 3000 })
      await page.waitForTimeout(600)

      // Confirm salvage dialog
      const confirmOk = page.locator('.forge-confirm-ok')
      if (await confirmOk.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmOk.click()
        // Wait for salvage animation to complete
        await page.waitForTimeout(2000)
        forgeResult.salvage_succeeded = true
        forgeResult.essence_after_salvage = await parseEssence(page)
        console.log(`   ✅ Item salvaged (essence: ${forgeResult.essence_after_salvage ?? '?'})`)
      }
    } catch (err) {
      console.log(`   ⚠️ Salvage attempt failed: ${err.message}`)
    }
  } else {
    console.log('   No items to salvage')
  }
  // Fallback if salvage was not performed
  if (forgeResult.essence_after_salvage === null) {
    forgeResult.essence_after_salvage = forgeResult.essence_before
  }

  // ── Attempt Fusion ──────────────────────────────────────────────
  const fusionTab = page.locator('button[role="tab"]:has-text("Fusion"), .forge-tab:has-text("Fusion")')
  if (await isTabLocked(fusionTab)) {
    console.log(`   ⏭️ Fusion tab locked (Unlocks at LVL ${config.forgeUnlockLevel}), skipping forge test`)
    await leaveForge(page)
    return createSkippedForgeResult(`fusion tab locked (unlocks at LVL ${config.forgeUnlockLevel})`)
  }
  if (await fusionTab.isVisible({ timeout: 2000 }).catch(() => false)) {
    await fusionTab.click()
    await page.waitForTimeout(800)

    const selectableCards = page.locator('.forge-item-card:not(.disabled)')
    const selectableCount = await selectableCards.count().catch(() => 0)
    if (selectableCount >= 3) {
      forgeResult.fusion_attempted = true
      console.log(`   Attempting fusion (${selectableCount} items available)...`)
      try {
        // Select first 3 items for fusion
        for (let i = 0; i < 3 && i < selectableCount; i++) {
          await selectableCards.nth(i).click()
          await page.waitForTimeout(300)
        }

        // Click FUSE button
        const fuseBtn = page.locator('button[aria-label="Fuse items"], .forge-action-btn:has-text("FUSE")')
        if (await fuseBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
          await fuseBtn.click()
          await page.waitForTimeout(3000)
          forgeResult.fusion_succeeded = true
          forgeResult.essence_after_fusion = await parseEssence(page)
          console.log(`   ✅ Fusion completed (essence: ${forgeResult.essence_after_fusion ?? '?'})`)
        }
      } catch (err) {
        console.log(`   ⚠️ Fusion attempt failed: ${err.message}`)
      }
    } else {
      console.log(`   Not enough items for fusion (need 3, have ${selectableCount})`)
    }
  }
  // Fallback if fusion was not performed
  if (forgeResult.essence_after_fusion === null) {
    forgeResult.essence_after_fusion = forgeResult.essence_after_salvage
  }

  // ── Attempt Upgrade ─────────────────────────────────────────────
  const upgradeTab = page.locator('button[role="tab"]:has-text("Upgrade"), .forge-tab:has-text("Upgrade")')
  if (await isTabLocked(upgradeTab)) {
    console.log(`   ⏭️ Upgrade tab locked (Unlocks at LVL ${config.forgeUnlockLevel}), skipping forge test`)
    await leaveForge(page)
    return createSkippedForgeResult(`upgrade tab locked (unlocks at LVL ${config.forgeUnlockLevel})`)
  }
  if (await upgradeTab.isVisible({ timeout: 2000 }).catch(() => false)) {
    await upgradeTab.click()
    await page.waitForTimeout(800)

    // Check if we have essence for upgrade
    const currentEssence = await parseEssence(page)
    const upgradeCards = page.locator('.forge-item-card:not(.maxed):not(.disabled)')
    const upgradeCardCount = await upgradeCards.count().catch(() => 0)

    if (currentEssence !== null && currentEssence >= 25 && upgradeCardCount > 0) {
      forgeResult.upgrade_attempted = true
      console.log(`   Attempting upgrade (essence: ${currentEssence})...`)
      try {
        await upgradeCards.first().click()
        await page.waitForTimeout(500)

        const upgradeBtn = page.locator('button[aria-label="Upgrade item"], .forge-action-btn:has-text("UPGRADE")')
        if (await upgradeBtn.isVisible({ timeout: 2000 }).catch(() => false) && !(await upgradeBtn.isDisabled().catch(() => true))) {
          await upgradeBtn.click()
          await page.waitForTimeout(2000)
          forgeResult.upgrade_succeeded = true
          forgeResult.essence_after_upgrade = await parseEssence(page)
          console.log(`   ✅ Upgrade completed (essence: ${forgeResult.essence_after_upgrade ?? '?'})`)
        }
      } catch (err) {
        console.log(`   ⚠️ Upgrade attempt failed: ${err.message}`)
      }
    } else {
      console.log(`   Cannot upgrade: essence=${currentEssence}, items=${upgradeCardCount}`)
    }
  }
  // Fallback if upgrade was not performed
  if (forgeResult.essence_after_upgrade === null) {
    forgeResult.essence_after_upgrade = forgeResult.essence_after_fusion
  }

  // Compute per-operation essence changes
  if (forgeResult.essence_before !== null && forgeResult.essence_after_salvage !== null) {
    const diff = forgeResult.essence_after_salvage - forgeResult.essence_before
    forgeResult.salvage_essence_gained = diff > 0 ? Math.round(diff * 100) / 100 : null
  }
  if (forgeResult.essence_after_salvage !== null && forgeResult.essence_after_fusion !== null) {
    const diff = forgeResult.essence_after_salvage - forgeResult.essence_after_fusion
    forgeResult.fusion_cost = diff > 0 ? Math.round(diff * 100) / 100 : null
  }
  if (forgeResult.essence_after_fusion !== null && forgeResult.essence_after_upgrade !== null) {
    const diff = forgeResult.essence_after_fusion - forgeResult.essence_after_upgrade
    forgeResult.upgrade_cost = diff > 0 ? Math.round(diff * 100) / 100 : null
  }

  // Capture post-forge state
  forgeResult.essence_after = await parseEssence(page)
  forgeResult.items_after = await parseInventoryItemCount(page)
  console.log(`   Post-forge: essence=${forgeResult.essence_after ?? '?'}, items=${forgeResult.items_after ?? '?'}${forgeResult.salvage_essence_gained !== null ? `, salvage_gained=${forgeResult.salvage_essence_gained}` : ''}${forgeResult.fusion_cost !== null ? `, fusion_cost=${forgeResult.fusion_cost}` : ''}${forgeResult.upgrade_cost !== null ? `, upgrade_cost=${forgeResult.upgrade_cost}` : ''}`)

  await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-07-forge-after.png`) })

  // Navigate back to arena
  await leaveForge(page)
  console.log('🔨 Forge test complete')
  return forgeResult
}

async function run() {
  const now = new Date()
  const runKey = dateKey(now)
  const state = loadState()
  const isCurrentRun = state.run === runKey
  const zonedWeekday = getZonedWeekday(now, QA_TIME_ZONE)
  // QA Combat Fleet (#1387 Phase 1): when enabled, the run targets one of the
  // fleet members instead of the single persistent character.
  const { member: fleetMember, bandViolation: fleetBandViolation } = selectFleetMember(state, config.fleet)
  activeFleetMember = fleetMember
  const useFleet = fleetMember !== null
  // Fleet Phase 2.2 (#1387): a member whose last run failed retries with a
  // fresh character on the next run.
  const memberFailed = useFleet && Boolean(state?.fleet?.[fleetMember.name]?.last_run_failed)
  const usePersistent = !useFleet && config.persistentCharacter && zonedWeekday !== config.freshCharacterDay
  const isFreshDay = config.persistentCharacter && zonedWeekday === config.freshCharacterDay
  const savedCharacterName = state.character && (!isCurrentRun || state.exhausted !== true) ? state.character : null
  const savedDailyCharacterName = isFreshDay
    ? resolveReusableDailyCharacter(state, runKey)
    : savedCharacterName
  const persistentInfo = usePersistent
    ? resolvePersistentCharacter(state, now)
    : useFleet
      ? resolvePersistentCharacter(state?.fleet?.[fleetMember.name] ?? {}, now, fleetMember.name, fleetMember.minLevel, fleetMember.maxLevel)
      : null
  runStartTime = Date.now()

  console.log('═══════════════════════════════════════════')
  console.log('  🤖 QA Bot starting')
  console.log('═══════════════════════════════════════════')
  console.log(`  Config:`)
  console.log(`    baseUrl:        ${config.baseUrl}`)
  console.log(`    fightsPerRun:   ${config.fightsPerRun} (${config.pveOnly ? 'PvE only' : config.pveRatio > 0 ? 'mixed PvP/PvE' : 'PvP only'})`)
  console.log(`    pveRatio:       ${config.pveRatio}`)
  console.log(`    pveOnly:        ${config.pveOnly}`)
  console.log(`    fightTimeout:   ${config.fightTimeout}ms`)
  console.log(`    idleObserveMs:  ${config.idleObservationMs} (PvE idle observation)`)
  console.log(`    timeBudgetMs:   ${config.timeBudgetMs} (global run time budget)`)
  console.log(`    persistent:     ${config.persistentCharacter ? 'yes' : 'no'} (${config.persistentCharacterName}, fresh day=${config.freshCharacterDay}, max lvl=${config.persistentCharacterMaxLevel}, max age=${config.persistentCharacterMaxAgeDays}d)`)
  console.log(`    fleet:          ${useFleet ? `${fleetMember.name} (${config.fleet.length} members)` : 'off'}`)
  console.log(`    statsFile:      ${STATS_FILE}`)
  console.log(`    stateFile:      ${STATE_FILE}`)
  console.log(`    screenshotsDir: ${SCREENSHOTS_DIR}`)
  console.log(`    timeZone:       ${QA_TIME_ZONE}`)
  console.log(`    runKey:         ${runKey}`)
  console.log(`    savedFighter:   ${savedDailyCharacterName || 'none'}`)
  console.log(`    savedExhausted: ${state.run === runKey ? String(state.exhausted === true) : 'false'}`)
  console.log('    autoMode:       always disabled on the QA character')
  console.log('    offlineCheck:   after forge (page reload)')
  console.log(`    headless:       ${config.headless}`)
  console.log(`    slowMo:         ${config.slowMo}`)
  console.log(`  CWD: ${process.cwd()}`)
  console.log('───────────────────────────────────────────')
  if (fleetBandViolation) {
    console.log(`   ⚠️ Fleet band violation: ${fleetBandViolation.member} level=${fleetBandViolation.level} band=${fleetBandViolation.minLevel}-${fleetBandViolation.maxLevel}`)
  }

  if (!existsSync(SCREENSHOTS_DIR)) {
    mkdirSync(SCREENSHOTS_DIR, { recursive: true })
    console.log(`   📁 Created screenshots directory: ${SCREENSHOTS_DIR}`)
  } else {
    console.log(`   📁 Screenshots directory exists: ${SCREENSHOTS_DIR}`)
  }

  const browser = await chromium.launch({
    headless: config.headless,
    slowMo: config.slowMo,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  })

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  })

  // Telemetry must never count QA runs as players (#1230 part 2): the bot is a
  // smoke test, not an audience. navigator.webdriver already disables it, this
  // is the explicit belt-and-braces opt-out for every page of the context.
  await context.addInitScript(() => {
    try {
      localStorage.setItem('bitbrawler_telemetry_v1', JSON.stringify({ enabled: false }))
    } catch {
      // Storage unavailable on this page (about:blank): nothing to do.
    }
  })

  const page = await context.newPage()

  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log(`[BROWSER ERROR] ${msg.text()}`)
    }
  })

  page.on('pageerror', err => {
    console.log(`[PAGE ERROR] ${err.message}`)
  })

  // Auto-dismiss level-up overlay whenever it appears (prevents click interception)
  page.addLocatorHandler(
    page.locator('.level-up-pop-overlay'),
    async () => {
      const addBtns = page.locator('.stat-add-btn')
      const count = await addBtns.count()
      for (let i = 0; i < count; i++) {
        await addBtns.nth(0).click({ force: true, timeout: 2000 }).catch(() => {})
        await page.waitForTimeout(200)
      }
      await page.waitForSelector('.level-up-pop-overlay', { state: 'hidden', timeout: 3000 }).catch(() => {})
    }
  )

  // Auto-dismiss inventory overlay whenever it appears (prevents click interception)
  page.addLocatorHandler(
    page.locator('.inventory-overlay'),
    async () => {
      if (suppressInventoryHandler) return
      const closeBtn = page.locator('button[aria-label="Close inventory"], .inventory-close').first()
      if (await closeBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
        await closeBtn.click({ force: true, timeout: 2000 }).catch(() => {})
      } else {
        await page.locator('.inventory-overlay').first().click({ force: true, timeout: 2000 }).catch(() => {})
      }
      await page.waitForSelector('.inventory-overlay', { state: 'hidden', timeout: 3000 }).catch(() => {})
    },
    { noWaitAfter: true }
  )

  // The Return Ritual is non-dismissible and shows after >= 1h away while QA runs
  // are ~3h apart: auto-claim it so it never intercepts clicks (#1852).
  page.addLocatorHandler(
    page.locator('.return-ritual-overlay'),
    async () => {
      if (suppressReturnRitualHandler) return
      await dismissReturnRitual(page)
    },
    { noWaitAfter: true }
  )

  lastReturnRites = null
  page.addLocatorHandler(
    page.locator('.offline-gains-overlay'),
    async () => {
      if (suppressOfflineGainsHandler) return
      await page.locator('.offline-gains-overlay').first().click({ force: true, timeout: 2000 }).catch(() => {})
      await page.waitForSelector('.offline-gains-overlay', { state: 'hidden', timeout: 3000 }).catch(() => {})
    },
    { noWaitAfter: true }
  )

  const runRecord = {
    date: now.toISOString(),
    run: runKey,
    character: null,
    character_action: null,
    replaced_character: null,
    character_type: null,
    fleet_member: fleetMember?.name ?? null,
    fleet_band_violation: fleetBandViolation,
    fights: [],
    lootbox: null,
    auto_mode_enabled: false,
    auto_mode_sync_ok: false,
    arena_status: null,
    initial_stats: null,
    initial_level: null,
    ascension_level: null,
    initial_xp: null,
    final_xp: null,
    progression_curve: null,
    initial_max_hp: null,
    initial_equipment: null,
    initial_streak: null,
    final_stats: null,
    final_character_stats: null,
    final_max_hp: null,
    final_equipment: null,
    final_streak: null,
    lootbox_equipment: null,
    lootbox_streak: null,
    return_rites: null,
    pve_data: {
      fights: 0,
      wins: 0,
      xp_total: 0,
      monsters_faced: [],
      pve_shifted: false,
    },
    level_up_events: [],
    idle_runner: null,
    idle_fights: [],
    efficiency_panel: null,
    initial_essence: null,
    final_essence: null,
    essence: {
      before_idle: null,
      after_idle: null,
      per_fight: [],
      forge_before: null,
      forge_after_salvage: null,
      forge_after_fusion: null,
      forge_after_upgrade: null,
      forge_after: null,
      shop_before: null,
      shop_after: null,
      final: null,
      flow: {
        idle_gained: null,
        fights_change: null,
        salvage_gained: null,
        fusion_cost: null,
        upgrade_cost: null,
        forge_net: null,
        shop_cost: null,
        net_change: null,
      },
    },
    level_up_fx: null,
    offline_gains: null,
    no_legacy_overlay: null,
    forge: null,
    shop: null,
    cohort: null,
    combat_speed: 1,
    pvp_since_last_pve: resolveRunPvpSinceLastPve(state, runKey),
    skipped_inventory: null,
    skipped_fights: [],
    ui_feature_checks: null,
    comeback: {
      second_wind_essence: null,
      recovery_quest_active: null,
      recovery_claimed: null,
    },
    errors: [],
    load_times_ms: {},
    aborted: false,
    abort_reason: null,
  }

  try {
    console.log(`🌐 Navigating to ${config.baseUrl}...`)
    const startLoad = Date.now()
    await page.goto(config.baseUrl, { waitUntil: 'networkidle', timeout: 30000 })
    runRecord.load_times_ms.home = Date.now() - startLoad
    console.log(`   Loaded in ${runRecord.load_times_ms.home}ms`)

    await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-01-home.png`) })
    await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-02-pre-auth.png`) })

    let authResult
    if (persistentInfo) {
      if (persistentInfo.reset) {
        console.log(`♻️ Persistent QA fighter reset (level cap / max age / out of band reached) — creating ${persistentInfo.name}`)
        authResult = await createCharacterWithName(page, persistentInfo.name, { allowFreshFallback: !useFleet })
      } else if (memberFailed) {
        console.log(`   ♻️ Fleet member ${fleetMember.name} — last run failed, retrying with its own character (#1387)`)
        authResult = await loginOrCreatePersistentCharacter(page, runKey, persistentInfo.name)
        runRecord.character_action = 'retry-after-failure'
        runRecord.retry_after_failure = true
      } else {
        authResult = await loginOrCreatePersistentCharacter(page, runKey, persistentInfo.name)
      }
      runRecord.character_type = 'persistent'
    } else {
      authResult = await loginOrCreateDailyCharacter(page, runKey, savedDailyCharacterName)
      runRecord.character_type = 'fresh'
    }
    runRecord.character = authResult.character
    runRecord.character_action = authResult.outcome
    if (authResult.arenaLoadMs !== null) {
      runRecord.load_times_ms.arena = authResult.arenaLoadMs
      console.log(`   Arena loaded in ${runRecord.load_times_ms.arena}ms (${authResult.outcome})`)
    }
    console.log(`🎭 Active QA fighter: ${runRecord.character} (${runRecord.character_type})`)
    let activeGeneration = persistentInfo ? persistentInfo.generation : null
    let activeCreatedAt = persistentInfo
      ? (authResult.outcome === 'created' || persistentInfo.reset ? now.toISOString() : (persistentInfo.createdAt || now.toISOString()))
      : null
    if (persistentInfo && !persistentInfo.reset) {
      const reuseLevel = parseLevelFromText(await readBodyText(page))
      const resetCap = activeFleetMember?.maxLevel ?? config.persistentCharacterMaxLevel
      const resetHeadroom = activeFleetMember ? 0 : PERSISTENT_RESET_LEVEL_HEADROOM
      if (shouldForcePersistentReset(reuseLevel, resetCap, resetHeadroom)) {
        console.log(`♻️ Persistent fighter already at LVL ${reuseLevel} (cap ${resetCap}, idle cron overshoot) — forcing a new generation now`)
        persistQaState(runKey, runRecord.character, 'overlevel-detected', false, {
          character_type: runRecord.character_type,
          persistent_generation: activeGeneration,
          persistent_created_at: activeCreatedAt,
          persistent_reset_ready: true,
          pvp_since_last_pve: runRecord.pvp_since_last_pve ?? 0,
        })
        const nextGeneration = activeGeneration + 1
        const forcedReset = await createCharacterWithName(
          page,
          persistentNameForGeneration(activeFleetMember?.name ?? config.persistentCharacterName, nextGeneration),
          { allowFreshFallback: !useFleet },
        )
        runRecord.replaced_character = runRecord.character
        authResult = forcedReset
        runRecord.character = forcedReset.character
        runRecord.character_action = 'reset-overlevel'
        activeGeneration = nextGeneration
        activeCreatedAt = now.toISOString()
        console.log(`🎭 Active QA fighter: ${runRecord.character} (${runRecord.character_type})`)
      }
    }
    if (persistentInfo) {
      persistQaState(runKey, runRecord.character, runRecord.character_action, false, {
        character_type: runRecord.character_type,
        persistent_generation: activeGeneration,
        persistent_created_at: activeCreatedAt,
        persistent_reset_ready: false,
        pvp_since_last_pve: runRecord.pvp_since_last_pve ?? 0,
      })
    } else {
      persistQaState(runKey, runRecord.character, authResult.outcome, false, {
        character_type: runRecord.character_type,
        pvp_since_last_pve: runRecord.pvp_since_last_pve ?? 0,
      })
    }

    const bandFloor = useFleet && typeof fleetMember.minLevel === 'number' ? fleetMember.minLevel : null
    const bootstrapTarget = persistentInfo?.bootstrapLevel
      ?? (runRecord.character_action === 'reset-overlevel' ? bandFloor : null)
    if (bootstrapTarget !== null) {
      await bootstrapFleetCharacterLevel(context, page, bootstrapTarget)
    }

    await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-03-arena.png`) })

    // ── Capture initial stats ─────────────────────────────────────
    const preFightText = await page.locator('body').innerText().catch(() => '')
    runRecord.initial_level = parseLevelFromText(preFightText)
    runRecord.initial_xp = parseXpFromText(preFightText)
    runRecord.progression_curve = await parseProgressionCurveFromPage(page, runRecord.initial_level)
    runRecord.initial_stats = await parseCharacterStats(page)
    runRecord.ascension_level = await parseAscensionLevelFromPage(page)
    runRecord.initial_max_hp = await parseMaxHp(page)
    runRecord.initial_equipment = await parseEquippedItems(page)
    runRecord.initial_streak = await parseStreak(page)
    console.log(`   Initial stats: level=${runRecord.initial_level}, ascension=${runRecord.ascension_level}, xp=${JSON.stringify(runRecord.initial_xp)}, progression=${JSON.stringify(runRecord.progression_curve)}, stats=${JSON.stringify(runRecord.initial_stats)}, maxHp=${runRecord.initial_max_hp}`)
    if (runRecord.initial_equipment.length > 0) {
      console.log(`   Equipment: ${runRecord.initial_equipment.map(e => `${e.slot}=${e.name}`).join(', ')}`)
    }

    await disableAutoModeAtRunStart(page, runRecord)

    if (useFleet && fleetMember) {
      runRecord.fleet_band_violation = typeof runRecord.initial_level === 'number'
        ? resolveFleetBandViolation(fleetMember, runRecord.initial_level)
        : fleetBandViolation
    }

    const fleetUnderBand = useFleet && fleetMember
      ? isFleetMemberInBand(runRecord.initial_level, fleetMember) === false
      : false
    const fightBudget = resolveFightBudget(config.fightsPerRun, fleetUnderBand)
    if (fightBudget > config.fightsPerRun) {
      console.log(`   ⚔️ ${fleetMember.name} sous sa bande (LVL ${runRecord.initial_level ?? '?'} < ${fleetMember.minLevel ?? '?'}) — quota quotidien complet: ${fightBudget} combats`)
    }

    // ── Cohorte QA (QA-COHORT-V2, #1230, #1450) ───────────────────
    // Résolue UNE seule fois, au début du run. Priorité au membre de flotte
    // (contrat v2) pour éviter de confondre profil de dépense et bande de
    // niveau ; fallback level-based pour les runs sans fleet_member. Sans
    // cohorte résolue, le run garde le comportement historique.
    const cohort = runRecord.fleet_band_violation
      ? null
      : resolveShopCohort(config.cohorts, runRecord.initial_level, config.cohort, runRecord.fleet_member)
    if (cohort) {
      runRecord.cohort = { name: cohort.name, essence_budget: cohort.essenceBudget }
      const cohortSource = runRecord.fleet_member ? `fleet=${runRecord.fleet_member}` : `level=${runRecord.initial_level ?? '?'}`
      console.log(`🧪 QA cohort: ${cohort.name} (${cohortSource}, budget ${cohort.essenceBudget} 💎/offre)`)
    } else if (runRecord.fleet_band_violation) {
      const violation = runRecord.fleet_band_violation
      console.log(`   ⛔ QA cohort excluded: ${violation.member} level ${violation.level ?? '?'} outside band ${violation.minLevel ?? '?'}-${violation.maxLevel ?? '?'}`)
    } else if (config.cohort) {
      console.log(`   ⚠️ QA_COHORT=${config.cohort} absent de config.cohorts — run sans budget de cohorte`)
    }

    try {
      const speedResult = await ensureCombatSpeed2x(page)
      runRecord.combat_speed = speedResult.after
      console.log(`   Combat speed: ${speedResult.before}x → ${speedResult.after}x (toggled=${speedResult.toggled})`)
    } catch (e) {
      try {
        runRecord.combat_speed = await getCombatSpeed(page)
      } catch {
        runRecord.combat_speed = 1
      }
      console.log(`   ⚠️ Combat speed check failed, fallback ${runRecord.combat_speed}x: ${e.message}`)
    }

    // ── PvE Idle Observation ──────────────────────────────────────
    console.log('')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('  🎮 PvE Idle Combat Observation')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

    // Capture essence BEFORE idle observation
    const preIdleEssenceBadge = await parseEssenceBadge(page)
    runRecord.essence.before_idle = preIdleEssenceBadge.value
    if (preIdleEssenceBadge.badge_visible) {
      console.log(`   Pre-idle essence badge: ${preIdleEssenceBadge.value} (fractional: ${preIdleEssenceBadge.displayed_as_fractional})`)
    }

    const remainingBudgetMs = timeBudgetRemainingMs()
    if (timeBudgetExceeded()) {
      console.log(`   ⏰ Time budget exceeded (${remainingBudgetMs}ms remaining), skipping idle observation`)
      runRecord.idle_runner = null
    } else {
      const idleDuration = Math.min(config.idleObservationMs, remainingBudgetMs)
      const deadline = Date.now() + remainingBudgetMs
      runRecord.idle_runner = await observeIdleCombat(page, idleDuration, deadline)
    }

    // Convert idle_runner observation to structured idle_fights records
    if (runRecord.idle_runner && runRecord.idle_runner.xp_events.length > 0) {
      runRecord.idle_fights = runRecord.idle_runner.xp_events.map(evt => ({
        result: evt.result?.toUpperCase().includes('VICTORY') ? 'victory' : 'defeat',
        xp: evt.xp,
        essence: evt.essence ?? null,
        monster: evt.monster,
      }))
      console.log(`   Converted ${runRecord.idle_fights.length} idle fight(s) to structured idle_fights`)
    }

    if (!timeBudgetExceeded()) {
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-04-pve-idle.png`) })
    } else {
      console.log('   ⏰ Time budget exceeded, skipping idle screenshot')
    }

    // Capture efficiency panel and essence after idle observation
    runRecord.efficiency_panel = await parseEfficiencyPanel(page)
    if (runRecord.efficiency_panel) {
      console.log(`   Efficiency: essence/min=${runRecord.efficiency_panel.essence_per_min}, ETA=${runRecord.efficiency_panel.next_level_eta}, power=${runRecord.efficiency_panel.power_ratio}, interval=${runRecord.efficiency_panel.interval}`)
    }

    const postIdleEssenceBadge = await parseEssenceBadge(page)
    runRecord.essence.after_idle = postIdleEssenceBadge.value
    if (postIdleEssenceBadge.badge_visible) {
      console.log(`   Post-idle essence badge: ${postIdleEssenceBadge.value} (fractional: ${postIdleEssenceBadge.displayed_as_fractional})`)
    }

    if (runRecord.idle_fights.length > 0 && typeof runRecord.essence.before_idle === 'number' && typeof runRecord.essence.after_idle === 'number') {
      const hasEssence = runRecord.idle_fights.some(f => typeof f.essence === 'number' && Number.isFinite(f.essence))
      if (!hasEssence) {
        const totalIdle = Math.round((runRecord.essence.after_idle - runRecord.essence.before_idle) * 100) / 100
        if (Number.isFinite(totalIdle)) {
          if (totalIdle === 0) {
            for (const f of runRecord.idle_fights) f.essence = 0
          } else {
            const wins = runRecord.idle_fights.filter(f => f.result === 'victory').length
            const losses = runRecord.idle_fights.length - wins
            const denom = wins + losses * 0.3
            const winEss = denom > 0 ? totalIdle / denom : totalIdle / runRecord.idle_fights.length
            const lossEss = winEss * 0.3
            let assignedTotal = 0
            for (let i = 0; i < runRecord.idle_fights.length; i++) {
              const isWin = runRecord.idle_fights[i].result === 'victory'
              let val = isWin ? winEss : lossEss
              val = Math.round(val * 100) / 100
              if (i === runRecord.idle_fights.length - 1) val = Math.round((totalIdle - assignedTotal) * 100) / 100
              runRecord.idle_fights[i].essence = val
              assignedTotal += val
            }
          }
          runRecord.essence.flow.idle_gained = totalIdle
          console.log(`   Idle essence distributed: total ${totalIdle} across ${runRecord.idle_fights.length} fights`)
        }
      }
    }

    // Capture level-up FX state after idle
    runRecord.level_up_fx = await parseLevelUpFx(page)
    if (runRecord.level_up_fx.detected) {
      console.log(`   Level-up FX: glow=${runRecord.level_up_fx.glow_class_applied}, text=${runRecord.level_up_fx.float_text_shown}, level=${runRecord.level_up_fx.level}`)
    }

    // Verify no legacy overlay elements exist
    runRecord.no_legacy_overlay = await verifyNoLegacyOverlay(page)
    if (!runRecord.no_legacy_overlay.all_clear) {
      console.log(`   ⚠️ Legacy overlay elements still present: ${JSON.stringify(runRecord.no_legacy_overlay)}`)
    }

    // ── UI Feature Checks (tabs, boss selector, biome selector, rates) ──
    console.log('')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('  🧪 UI Feature Checks')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    await captureUiFeatureChecks(page, runRecord).catch(err => {
      runRecord.errors.push(`UI feature checks failed: ${err.message}`)
    })

    // Ensure PvP mode for start of fight sequence (skip if PvP is level-gated)
    const preFightLevel = parseLevelFromText(await page.locator('body').innerText().catch(() => ''))
    if (preFightLevel === null || preFightLevel >= config.pvpUnlockLevel) {
      await togglePveMode(page, false)
      await page.waitForTimeout(500)
    } else {
      console.log(`   ⏭️ PvP locked until LVL ${config.pvpUnlockLevel} (character level: ${preFightLevel}), staying in PvE mode`)
    }

    // ── Fight Sequence (mixed PvP/PvE) ────────────────────────────
    console.log('')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log(`  ⚔️ Fight Sequence (${config.pveOnly ? 'PvE only' : config.pveRatio > 0 ? `PvP/PvE ratio: ${config.pveRatio}` : 'PvP only'})`)
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

    await runFightSequence(page, runKey, runRecord, preFightLevel, fightBudget)

    await page.waitForSelector('.combat-overlay', { state: 'hidden', timeout: 5000 }).catch(() => {})
    const overlayStillPresent = await page.evaluate(() => document.querySelector('.combat-overlay') !== null).catch(() => false)
    if (overlayStillPresent) {
      await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-overlay-blocked.png`) }).catch(() => {})
      runRecord.skipped_inventory = 'overlay'
      console.log('   ⚠️ Combat overlay persists after 5s — skipping Inventory click (overlay)')
    }

    // Populate pve_data from fight sequence (captures monster names from PvE results)
    const pveFights = runRecord.fights.filter(f => f.fight_type === 'pve')
    if (pveFights.length > 0) {
      runRecord.pve_data.fights = pveFights.length
      runRecord.pve_data.wins = pveFights.filter(f => f.result === 'victory').length
      runRecord.pve_data.xp_total = pveFights.reduce((sum, f) => sum + (f.xp || 0), 0)
      const monsters = pveFights.map(f => f.monster_name).filter(Boolean)
      runRecord.pve_data.monsters_faced = [...new Set(monsters)]
    }
    // Boss fights (fight_type === 'boss') are logged in pve_data too (#705)
    const bossFights = runRecord.fights.filter(f => f.fight_type === 'boss')
    if (bossFights.length > 0) {
      runRecord.pve_data.boss_fights = bossFights.length
      runRecord.pve_data.boss_wins = bossFights.filter(f => f.result === 'victory').length
    }

    // ── Final Stats ───────────────────────────────────────────────
    await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-05-stats-debug.png`) })

    const finalText = await page.locator('body').innerText()
    console.log('   Raw body text (first 500 chars):', finalText.slice(0, 500))

    const levelMatch = finalText.match(/LVL\s*(\d+)/i)
    const xpTotalMatch = finalText.match(/(\d+)\s*\/\s*\d+\s*XP/i)
    const recordMatch  = finalText.match(/W\s*(\d+)\s+L\s*(\d+)/i)

    runRecord.final_xp = parseXpFromText(finalText)

    runRecord.final_stats = {
      level: levelMatch ? parseInt(levelMatch[1]) : null,
      xp: xpTotalMatch ? parseInt(xpTotalMatch[1]) : null,
      wins: recordMatch ? parseInt(recordMatch[1]) : null,
      losses: recordMatch ? parseInt(recordMatch[2]) : null,
    }
    console.log('   Final stats:', JSON.stringify(runRecord.final_stats), 'final XP:', JSON.stringify(runRecord.final_xp))

    runRecord.final_character_stats = await parseCharacterStats(page)
    runRecord.final_max_hp = await parseMaxHp(page)
    if (runRecord.skipped_inventory === 'overlay') {
      runRecord.final_equipment = []
      runRecord.final_streak = runRecord.initial_streak ?? null
      console.log('   ⚠️ Skipping final equipment/streak parse — combat overlay blocked Inventory')
    } else {
      runRecord.final_equipment = await parseEquippedItems(page)
      runRecord.final_streak = await parseStreak(page)
    }
    console.log(`   Final character stats: ${JSON.stringify(runRecord.final_character_stats)}`)
    console.log(`   Final max HP: ${runRecord.final_max_hp}`)
    if (runRecord.final_equipment.length > 0) {
      console.log(`   Equipment: ${runRecord.final_equipment.map(e => `${e.slot}=${e.name}`).join(', ')}`)
    }

    // ── Lootbox ───────────────────────────────────────────────────
    const finalArenaStatus = await readArenaStatus(page)
    const fighterExhausted =
      finalArenaStatus.isResting ||
      (finalArenaStatus.fightsAvailable !== null && finalArenaStatus.fightsAvailable <= 0)
    if (runRecord.skipped_inventory === 'overlay') {
      runRecord.lootbox = { available: false, opened: false, reason: 'overlay-blocked', skipped_inventory: 'overlay' }
      runRecord.lootbox_equipment = []
      runRecord.lootbox_streak = runRecord.final_streak
      console.log('   ⚠️ Skipping lootbox — combat overlay blocked Inventory (marked skipped_inventory: overlay)')
    } else {
      runRecord.lootbox = await handleDailyLootbox(page, runKey)
      runRecord.lootbox_equipment = await parseEquippedItems(page)
      if (runRecord.lootbox_equipment.length > 0) {
        console.log(`   Lootbox equipment: ${runRecord.lootbox_equipment.map(e => `${e.slot}=${e.name}${e.rarity ? ` (${e.rarity})` : ''}`).join(', ')}`)
      }
      runRecord.lootbox_streak = await parseStreak(page)
      if (runRecord.lootbox_streak !== null) {
        console.log(`   Lootbox streak: ${runRecord.lootbox_streak}`)
      }
    }

    runRecord.auto_mode_enabled = false
    runRecord.auto_mode_sync_ok = await syncAutoMode(page, false)
    if (persistentInfo) {
      const resetCap = activeFleetMember?.maxLevel ?? config.persistentCharacterMaxLevel
      const resetHeadroom = activeFleetMember ? 0 : PERSISTENT_RESET_LEVEL_HEADROOM
      const persistentResetReady =
        runRecord.final_stats?.level !== null &&
        runRecord.final_stats?.level !== undefined &&
        runRecord.final_stats.level >= resetCap - resetHeadroom
      persistQaState(runKey, runRecord.character, runRecord.character_action, fighterExhausted, {
        character_type: runRecord.character_type,
        persistent_generation: activeGeneration,
        persistent_created_at: activeCreatedAt,
        persistent_reset_ready: persistentResetReady,
        pvp_since_last_pve: runRecord.pvp_since_last_pve ?? 0,
      })
      if (persistentResetReady) {
        console.log(`   ♻️ Persistent fighter reached LVL ${runRecord.final_stats.level} (cap ${resetCap}) — next run will create a new generation`)
      }
    } else {
      persistQaState(runKey, runRecord.character, runRecord.character_action, fighterExhausted, {
        character_type: runRecord.character_type,
        pvp_since_last_pve: runRecord.pvp_since_last_pve ?? 0,
      })
    }
    console.log(`   Fighter exhausted for today: ${fighterExhausted ? 'yes' : 'no'}`)

    // ── Forge ─────────────────────────────────────────────────────
    const forgeLevel = runRecord.final_stats?.level ?? runRecord.initial_level
    const equippedItemNames = [...(runRecord.final_equipment ?? []), ...(runRecord.lootbox_equipment ?? [])]
      .map((item) => item.name)
      .filter(Boolean)
    if (timeBudgetExceeded()) {
      console.log('   ⏰ Time budget exceeded, skipping forge test')
      runRecord.forge = createSkippedForgeResult('time budget exceeded')
    } else {
      runRecord.forge = await testForgeSystem(page, runKey, forgeLevel, equippedItemNames)
    }
    runRecord.essence.forge_before = runRecord.forge.essence_before
    runRecord.essence.forge_after_salvage = runRecord.forge.essence_after_salvage
    runRecord.essence.forge_after_fusion = runRecord.forge.essence_after_fusion
    runRecord.essence.forge_after_upgrade = runRecord.forge.essence_after_upgrade
    runRecord.essence.forge_after = runRecord.forge.essence_after
    if (runRecord.forge.salvage_essence_gained !== null) {
      console.log(`   🔨 Essence gained from salvage: ${runRecord.forge.salvage_essence_gained}`)
    }
    if (runRecord.forge.fusion_cost !== null) {
      console.log(`   🔨 Fusion cost: ${runRecord.forge.fusion_cost}`)
    }
    if (runRecord.forge.upgrade_cost !== null) {
      console.log(`   🔨 Upgrade cost: ${runRecord.forge.upgrade_cost}`)
    }

    // ── Shop ──────────────────────────────────────────────────────
    console.log('')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log('  🏪 8-Bit Emporium')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

    const shopLevel = runRecord.final_stats?.level ?? runRecord.initial_level
    if (runRecord.skipped_inventory === 'overlay') {
      console.log('   ⚠️ Skipping shop — combat overlay blocked Inventory (marked skipped_inventory: overlay)')
      runRecord.shop = createSkippedShopResult('overlay-blocked')
    } else if (timeBudgetExceeded()) {
      console.log('   ⏰ Time budget exceeded, skipping shop test')
      runRecord.shop = createSkippedShopResult('time budget exceeded')
    } else {
      runRecord.shop = await testShopSystem(page, runKey, shopLevel, runRecord.cohort)
    }
    runRecord.essence.shop_before = runRecord.shop.essence_before
    runRecord.essence.shop_after = runRecord.shop.essence_after
    runRecord.shop_data = runRecord.shop.shop_data
    if (runRecord.shop.purchased) {
      console.log(`   ✅ Purchased offer #${(runRecord.shop_data?.purchased_offer ?? 0) + 1} (cost: ${runRecord.shop.cost}, rarity: ${runRecord.shop.item_rarity ?? 'N/A'})`)
    }
    if (runRecord.shop_data?.budget_limited) {
      console.log(`   ⏸️ Achat bloqué par le budget de cohorte ${runRecord.cohort?.name ?? '?'} (${runRecord.shop_data.budget_blocked_price} 💎 > ${runRecord.shop_data.essence_budget} 💎)`)
    }
    if (runRecord.shop_data?.offers?.length > 0) {
      console.log(`   📋 Shop offers tracked: ${runRecord.shop_data.offers.length} offers`)
    }

    // ── Capture final essence ─────────────────────────────────────
    const finalEssenceBadge = await parseEssenceBadge(page)
    runRecord.essence.final = finalEssenceBadge.value
    if (finalEssenceBadge.badge_visible) {
      console.log(`   💎 Final essence: ${finalEssenceBadge.value}`)
    }

    // ── Offline Gains ─────────────────────────────────────────────
    if (timeBudgetExceeded()) {
      console.log('   ⏰ Time budget exceeded, skipping offline gains check')
      runRecord.offline_gains = {
        notification_shown: false,
        offline_time: null,
        fights: null,
        xp_gained: null,
        essence_gained: null,
        levels_gained: null,
        claimed: false,
      }
    } else {
      console.log('')
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
      console.log('  💤 Offline Gains Check')
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')

      runRecord.offline_gains = await checkOfflineGains(page, runKey)
      if (runRecord.offline_gains.notification_shown) {
        console.log(`   Offline time: ${runRecord.offline_gains.offline_time}, XP=${runRecord.offline_gains.xp_gained}, essence=${runRecord.offline_gains.essence_gained}, claimed=${runRecord.offline_gains.claimed}`)
      }
    }

    await page.screenshot({ path: join(SCREENSHOTS_DIR, `${runKey}-06-final.png`) })

    runRecord.comeback = await captureComebackState(page)
    if (runRecord.comeback) {
      console.log(`   🛡️ Comeback: second_wind=${runRecord.comeback.second_wind_essence ?? 'null'}, quest_active=${runRecord.comeback.recovery_quest_active ?? 'null'}, claimed=${runRecord.comeback.recovery_claimed ?? 'null'}`)
    }

    // ── Compute essence flow ──────────────────────────────────────
    const e = runRecord.essence
    if (e.before_idle !== null && e.after_idle !== null) {
      e.flow.idle_gained = Math.round((e.after_idle - e.before_idle) * 100) / 100
    }
    if (e.per_fight.length >= 2) {
      const first = e.per_fight[0]
      const last = e.per_fight[e.per_fight.length - 1]
      if (first !== null && last !== null && e.after_idle !== null) {
        e.flow.fights_change = Math.round((last - e.after_idle) * 100) / 100
      }
    }
    if (e.forge_before !== null && e.forge_after_salvage !== null) {
      e.flow.salvage_gained = Math.round((e.forge_after_salvage - e.forge_before) * 100) / 100
    }
    if (e.forge_after_salvage !== null && e.forge_after_fusion !== null) {
      e.flow.fusion_cost = Math.round((e.forge_after_salvage - e.forge_after_fusion) * 100) / 100
    }
    if (e.forge_after_fusion !== null && e.forge_after_upgrade !== null) {
      e.flow.upgrade_cost = Math.round((e.forge_after_fusion - e.forge_after_upgrade) * 100) / 100
    }
    if (e.forge_before !== null && e.forge_after !== null) {
      e.flow.forge_net = Math.round((e.forge_after - e.forge_before) * 100) / 100
    }
    if (e.shop_before !== null && e.shop_after !== null) {
      const change = e.shop_after - e.shop_before
      e.flow.shop_cost = change <= 0 ? Math.round(Math.abs(change) * 100) / 100 : null
    }
    if (e.before_idle !== null && e.final !== null) {
      e.flow.net_change = Math.round((e.final - e.before_idle) * 100) / 100
    }
    console.log(`   📊 Essence flow: idle=${e.flow.idle_gained ?? '?'}, fights=${e.flow.fights_change ?? '?'}, forge=${e.flow.forge_net ?? '?'}, shop=${e.flow.shop_cost ?? '?'}, net=${e.flow.net_change ?? '?'}`)

    // Set initial_essence/final_essence for analyzer compat
    runRecord.initial_essence = e.before_idle ?? e.after_idle
    runRecord.final_essence = e.final

    // ── Save ──────────────────────────────────────────────────────
    // Phase 2.1 (#1387): record the crash patterns of this run on the stats record.
    runRecord.return_rites = lastReturnRites
    runRecord.error_patterns = classifyQaRunErrors(runRecord)
    const stats = loadStats()
    stats.push(runRecord)
    saveStats(stats)

    // Fleet Phase 1 (#1387): record the member's final level for the rotation.
    if (useFleet && fleetMember) {
      const memberEntry = persistFleetMemberState(runRecord, activeGeneration, activeCreatedAt)
      console.log(`   📊 Fleet member ${fleetMember.name}: level=${memberEntry?.level ?? '?'}, band_violation=${memberEntry?.band_violation ? 'yes' : 'no'}, needs_reseed=${memberEntry?.needs_reseed ? 'yes' : 'no'}, last_run=${memberEntry?.last_run ?? '?'}`)
    }
    console.log(`✅ Stats saved (run #${stats.length})`)

  } catch (err) {
    console.error('❌ Error:', err.message)
    console.error(`   Stack: ${err.stack}`)
    runRecord.errors.push(err.message)
    runRecord.return_rites = lastReturnRites
    runRecord.error_patterns = classifyQaRunErrors(runRecord)
    const abortReason = config.abortOnInfraError ? normalizeAbortReason(err) : null
    runRecord.aborted = abortReason !== null
    runRecord.abort_reason = abortReason

    if (typeof page !== 'undefined' && page) {
      const errorScreenshot = join(SCREENSHOTS_DIR, `${runKey}-error.png`)
      await page.screenshot({ path: errorScreenshot }).catch(e => console.error(`   Could not save error screenshot: ${e.message}`))
      console.log(`   Screenshot saved: ${errorScreenshot}`)
    }

    if (runRecord.aborted) {
      try {
        persistAbortedRun(runKey, runRecord, abortReason)
        console.log(`⚠️ Aborted run not persisted to stats (${abortReason})`)
      } catch (persistErr) {
        console.error(`❌ Could not persist aborted run state: ${persistErr.message}`)
      }
    } else {
      try {
        const stats = loadStats()
        stats.push(runRecord)
        saveStats(stats)
        console.log(`✅ Error stats saved (run #${stats.length})`)
        if (useFleet && fleetMember) {
          try {
            persistFleetMemberState(runRecord)
          } catch (fleetErr) {
            console.error(`❌ Could not persist fleet member state: ${fleetErr.message}`)
          }
        }
      } catch (saveErr) {
        console.error(`❌ Could not save error stats: ${saveErr.message}`)
      }
    }
  } finally {
    await browser.close()
    console.log('🏁 Browser closed')
    console.log('═══════════════════════════════════════════')
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectExecution) {
  run()
}
