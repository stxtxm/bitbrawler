/**
 * QA Analysis Tests
 *
 * Tests for the QA stats analysis aggregation logic that handles:
 * - PvE monster data
 * - Equipment data 
 * - Streak data
 *
 * These test the pure computation logic used in scripts/analyze-qa-stats.ts
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  isAttackableArenaStatus,
  shouldFallbackToPvpAfterPveCta,
  didFightStart,
  decideFightTypeForIndex,
  FIGHT_START_GRACE_MS,
  shouldSkipForEnergy,
  capFightAttempts,
  aggregateSkipReasons,
  formatSkipSummary,
  resolveShopCohort,
  resolveRunCohort,
  isPurchaseWithinBudget,
  computeBossDataFreshness,
  buildBossDataStaleIssue,
  BOSS_DATA_STALE_DAYS,
} from '../../utils/qa-bot-helpers'
import { IDLE_CONFIG } from '../../config/idleConfig'
import {
  analyze,
  computeAscensionAnalysis,
  computeFleetAnalysis,
  characterBuildValid,
  isNonRatedFight,
  type RunRecord as QARunRecord,
  computeWinRateCi95,
  selectRecentFightsByCount,
  computeDataFreshness,
  RECENT_WINDOW_FIGHTS,
  WIN_RATE_CI_ALERT_PTS,
} from '../../../scripts/analyze-qa-stats'
import { getLuckAllocationCap } from '../../utils/statUtils'

// ── Types matching RunRecord from analyze-qa-stats.ts ──

interface FightRecord {
  result: 'victory' | 'defeat' | 'draw'
  xp: number | null
  fight_duration_ms: number
  max_hp?: number | null
  fight_type?: 'pvp' | 'pve' | 'boss' | 'idle'
  monster_name?: string | null
  essence_gained?: number | null
  training?: boolean
  boss_hp_left?: number | null
  boss_max_hp?: number | null
  boss_attunement_pct?: number | null
  level_before_fight?: number | null
}

interface LootboxResult {
  available: boolean
  opened?: boolean
  item?: string | null
  rarity?: string | null
  item_stats?: string[]
  reason?: string
  raw_text?: string
}

interface IdleFightRecord {
  result: 'victory' | 'defeat'
  xp: number | null
  essence: number | null
  monster?: string | null
}

interface FleetBandViolation {
  member: string
  level: number | null
  minLevel: number | null
  maxLevel: number | null
}

interface RunRecord {
  date: string
  run: string
  character: string
  fights: FightRecord[]
  idle_fights?: IdleFightRecord[]
  idle_runner?: {
    xp_events?: Array<{ result?: string; xp?: number; monster?: string }>
  }
  lootbox?: LootboxResult | null
  initial_equipment?: Array<{ slot: string; name: string; rarity?: string }> | null
  final_equipment?: Array<{ slot: string; name: string; rarity?: string }> | null
  lootbox_equipment?: Array<{ slot: string; name: string; rarity?: string }> | null
  initial_streak?: number | null
  final_streak?: number | null
  lootbox_streak?: number | null
  initial_max_hp?: number | null
  final_max_hp?: number | null
  character_action?: string | null
  replaced_character?: string | null
  character_type?: 'fresh' | 'persistent' | null
  cohort?: { name: string; essence_budget: number | null } | null
  initial_level?: number | null
  ascension_level?: number | null
  initial_xp?: { current: number; max: number } | null
  final_xp?: { current: number; max: number } | null
  final_stats?: { level: number | null; xp: number | null; wins: number | null; losses: number | null } | null
  progression_curve?: { level: number; total_xp: number; xp_for_next: number; percent: number }
  pve_data?: {
    fights: number
    wins: number
    xp_total: number
    monsters_faced: string[]
    pve_shifted?: boolean
    boss_name?: string | null
    boss_locked_level?: number | null
    boss_hp?: number | null
    boss_max_hp?: number | null
  }
  ui_feature_checks?: {
    biome_ui?: {
      visible?: boolean
      options?: Array<{ name?: string; locked?: boolean; selected?: boolean; mult?: string }>
    } | null
  } | null
  bossProgresses?: Record<string, { totalKills?: number | null } | null> | null
  shop?: {
    visited?: boolean | null
    offers_count?: number | null
    skipped?: boolean | null
    skip_reason?: string | null
    essence_before?: number | null
    essence_after?: number | null
    purchased?: boolean | null
    cost?: number | null
    item_rarity?: string | null
  }
  shop_data?: {
    offers?: Array<{ name: string; rarity?: string | null; price: number | null }>
    purchased_offer?: number | null
    essence_after_purchase?: number | null
    essence_budget?: number | null
    budget_limited?: boolean | null
    budget_blocked_price?: number | null
  }
  skipped_fights?: Array<{ index: number; reason: string }>
  skipped_summary?: Record<string, number>
  essence?: {
    shop_before?: number | null
    shop_after?: number | null
    flow?: {
      idle_gained: number | null
      forge_net: number | null
      shop_cost: number | null
      salvage_gained: number | null
      fusion_cost: number | null
      upgrade_cost: number | null
    } | null
  }
  fleet_member?: string | null
  fleet_band_violation?: FleetBandViolation | null
  errors: string[]
}

interface EquipmentAnalysis {
  runs_with_data: number
  item_names: string[]
  unique_item_count: number
}

type StreakCohort = 'persistent' | 'fresh' | 'unknown'

interface StreakCohortAnalysis {
  cohort: StreakCohort
  runs_with_data: number
  avg_initial_streak: number
  avg_final_streak: number
}

interface StreakAnalysis {
  avg_initial_streak: number
  avg_final_streak: number
  runs_with_data: number
  runs_excluded_by_character_replacement: number
  mixed_cohorts: boolean
  cohorts: StreakCohortAnalysis[]
}

interface HpAnalysis {
  avg_initial_max_hp: number
  avg_final_max_hp: number
  avg_hp_growth_per_run: number
  runs_with_hp_data: number
  runs_excluded_by_character_replacement: number
}

// ── Pure analysis functions (mirroring analyze-qa-stats.ts logic) ──

function computePveMonsters(fights: FightRecord[]): Record<string, number> {
  const pveFights = fights.filter(f => f.fight_type === 'pve' && !isBossFight(f))
  const monsters: Record<string, number> = {}
  for (const f of pveFights) {
    if (f.monster_name) {
      const name = f.monster_name.trim()
      monsters[name] = (monsters[name] || 0) + 1
    }
  }
  return monsters
}

// Corrupted-name guard shared by the analyzer and the QA bot's body-text fallback
// (#710): names that are emoji-only, variation-selector remnants ("\uFE0F ARMOR"),
// or inventory group labels ("WEAPONS", "ARMOR", "ACCESSORIES") must never reach
// equipment_analysis.
const EQUIPMENT_GROUP_LABELS = new Set([
  'WEAPONS', 'ARMOR', 'ACCESSORIES', 'TRINKETS', 'SHIELDS', 'RINGS', 'AMULETS',
  'WANDS', 'STAFFS', 'BOWS', 'DAGGERS', 'HELMETS', 'BOOTS', 'GLOVES', 'CLOAKS', 'ROBES', 'CHARMS',
])

const EQUIPMENT_SLOT_FALLBACK_LABELS = new Set(['WEAPON', 'ARMOR', 'ACCESSORY'])

function sanitizeEquippedItemName(name: string): string {
  return String(name)
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s\-–—.:*"'()\[\]{}]+/u, '')
    .replace(/[\s×]+$/u, '')
    .trim()
}

function isEquipmentGroupLabel(name: string): boolean {
  const lettersOnly = String(name).replace(/[^a-zA-Z]/g, '').toUpperCase()
  return EQUIPMENT_GROUP_LABELS.has(lettersOnly)
}

function isValidEquippedItemName(name: string): boolean {
  const sanitized = sanitizeEquippedItemName(name)
  return (
    sanitized.length >= 2 &&
    /[a-zA-Z]/.test(sanitized) &&
    sanitized.toUpperCase() !== 'EMPTY' &&
    !isEquipmentGroupLabel(sanitized) &&
    !EQUIPMENT_SLOT_FALLBACK_LABELS.has(sanitized.toUpperCase())
  )
}

function computeEquipmentAnalysis(runs: RunRecord[]): EquipmentAnalysis | null {
  const runsWithEquipment = runs
    .filter(
      (r) => r.initial_equipment !== null && r.initial_equipment !== undefined && r.initial_equipment.length > 0
    )
    .filter((r) => r.initial_equipment!.some((e) => isValidEquippedItemName(e.name)))
  const runsWithLootboxEquipment = runs
    .filter(
      (r) => r.lootbox_equipment !== null && r.lootbox_equipment !== undefined && r.lootbox_equipment.length > 0
    )
    .filter((r) => r.lootbox_equipment!.some((e) => isValidEquippedItemName(e.name)))
  const allEquippedItems = [
    ...runsWithEquipment.flatMap(r => r.initial_equipment!.map(e => e.name).filter(isValidEquippedItemName)),
    ...runsWithLootboxEquipment.flatMap(r => r.lootbox_equipment!.map(e => e.name).filter(isValidEquippedItemName)),
  ]
  if (allEquippedItems.length === 0) return null

  return {
    runs_with_data: runsWithEquipment.length + runsWithLootboxEquipment.length,
    item_names: [...new Set(allEquippedItems)],
    unique_item_count: new Set(allEquippedItems).size,
  }
}

interface StreakStats {
  avg_initial_streak: number
  avg_final_streak: number
  runs_with_data: number
}

function resolveStreakCohort(r: RunRecord): StreakCohort {
  if (r.character_type === 'persistent') return 'persistent'
  if (r.character_type === 'fresh') return 'fresh'
  return 'unknown'
}

function computeStreakStats(runs: RunRecord[]): StreakStats | null {
  const STREAK_MIN = 0
  const STREAK_MAX = 365
  const isValidStreak = (v: number) => v >= STREAK_MIN && v <= STREAK_MAX

  const runsWithInitStreak = runs.filter(
    (r): r is RunRecord & { initial_streak: number } => typeof r.initial_streak === 'number'
  )
  const runsWithFinalStreak = runs.filter(
    (r): r is RunRecord & { final_streak: number } => typeof r.final_streak === 'number'
  )
  const runsWithLootboxStreak = runs.filter(
    (r): r is RunRecord & { lootbox_streak: number } => typeof r.lootbox_streak === 'number'
  )

  if (runsWithInitStreak.length === 0 && runsWithLootboxStreak.length === 0) return null

  const filteredInit = runsWithInitStreak.filter(r => isValidStreak(r.initial_streak))
  const filteredFinalHard = runsWithFinalStreak.filter(r => isValidStreak(r.final_streak))
  const filteredLootbox = runsWithLootboxStreak.filter(r => isValidStreak(r.lootbox_streak))

  let finalForAvg = filteredFinalHard
  if (filteredFinalHard.length >= 30) {
    const vals = filteredFinalHard.map(r => r.final_streak)
    const m = vals.reduce((s, v) => s + v, 0) / vals.length
    const variance = vals.reduce((s, v) => s + (v - m) * (v - m), 0) / vals.length
    const std = Math.sqrt(variance)
    if (std > 0) {
      finalForAvg = filteredFinalHard.filter(r => Math.abs(r.final_streak - m) / std <= 3)
    }
  }

  let initForAvg = filteredInit
  if (filteredInit.length >= 30) {
    const vals = filteredInit.map(r => r.initial_streak)
    const m = vals.reduce((s, v) => s + v, 0) / vals.length
    const variance = vals.reduce((s, v) => s + (v - m) * (v - m), 0) / vals.length
    const std = Math.sqrt(variance)
    if (std > 0) {
      initForAvg = filteredInit.filter(r => Math.abs(r.initial_streak - m) / std <= 3)
    }
  }

  const avgInitial = initForAvg.length > 0
    ? initForAvg.reduce((s, r) => s + r.initial_streak, 0) / initForAvg.length
    : 0
  const avgFinal = finalForAvg.length > 0
    ? finalForAvg.reduce((s, r) => s + r.final_streak, 0) / finalForAvg.length
    : (filteredLootbox.length > 0
      ? filteredLootbox.reduce((s, r) => s + r.lootbox_streak, 0) / filteredLootbox.length
      : 0)

  let runsWithData: number
  if (finalForAvg.length > 0) runsWithData = finalForAvg.length
  else if (filteredLootbox.length > 0) runsWithData = filteredLootbox.length
  else runsWithData = initForAvg.length

  if (runsWithInitStreak.length > 0 && runsWithLootboxStreak.length === 0 && finalForAvg.length === 0) {
    runsWithData = initForAvg.length
  }

  return {
    avg_initial_streak: avgInitial,
    avg_final_streak: avgFinal,
    runs_with_data: runsWithData,
  }
}

function computeStreakAnalysis(runs: RunRecord[]): StreakAnalysis | null {
  const hasAnyStreakData = (r: RunRecord) =>
    typeof r.initial_streak === 'number' ||
    typeof r.final_streak === 'number' ||
    typeof r.lootbox_streak === 'number'

  const runsExcludedByReplacement = runs.filter(r => hasAnyStreakData(r) && isCharacterReplacedRun(r)).length
  const eligibleRuns = runs.filter(r => !isCharacterReplacedRun(r))
  const globalStats = computeStreakStats(eligibleRuns)

  const cohortGroups = new Map<StreakCohort, RunRecord[]>()
  for (const r of eligibleRuns) {
    const name = resolveStreakCohort(r)
    const group = cohortGroups.get(name)
    if (group) group.push(r)
    else cohortGroups.set(name, [r])
  }

  const cohortOrder: StreakCohort[] = ['persistent', 'fresh', 'unknown']
  const cohorts: StreakCohortAnalysis[] = cohortOrder.flatMap(name => {
    const group = cohortGroups.get(name)
    if (!group) return []
    const stats = computeStreakStats(group)
    if (!stats) return []
    return [{ cohort: name, ...stats }]
  })

  if (!globalStats && runsExcludedByReplacement === 0) return null

  return {
    avg_initial_streak: globalStats?.avg_initial_streak ?? 0,
    avg_final_streak: globalStats?.avg_final_streak ?? 0,
    runs_with_data: globalStats?.runs_with_data ?? 0,
    runs_excluded_by_character_replacement: runsExcludedByReplacement,
    mixed_cohorts: cohorts.length > 1,
    cohorts,
  }
}

function computePveWinRate(pveFights: FightRecord[]): number {
  if (pveFights.length === 0) return 0
  const wins = pveFights.filter(f => f.result === 'victory')
  return wins.length / pveFights.length
}

// ── PvE→Boss shift helpers (mirror of analyze-qa-stats.ts #705) ──
// Since the #633 boss-toggle removal, PvE mode launches the raid boss fight
// (LOCKED LVL 30). Runs that hit the lock are marked pve_data.pve_shifted so
// monster PvE analysis is not mistaken for live data; boss fights are tracked
// separately via fight_type === 'boss' and excluded from the PvP bucket.

function computePveShiftedRuns(runs: RunRecord[]): RunRecord[] {
  return runs.filter(r => r.pve_data?.pve_shifted === true)
}

function isBossFight(f: FightRecord): boolean {
  return f.fight_type === 'boss' || (typeof f.monster_name === 'string' && f.monster_name.trim() === 'VOID TITAN')
}

function computeBossFightStats(fights: FightRecord[]): {
  boss_fights: number
  boss_win_rate: number | null
  boss_avg_xp_per_fight: number | null
  boss_avg_xp_per_loss: number | null
} {
  const bossFights = fights.filter(isBossFight)
  if (bossFights.length === 0) {
    return { boss_fights: 0, boss_win_rate: null, boss_avg_xp_per_fight: null, boss_avg_xp_per_loss: null }
  }
  const bossWins = bossFights.filter(f => f.result === 'victory')
  const bossXpCaptureFights = bossFights.filter(f => f.fight_type === 'boss')
  const bossWinXp = bossXpCaptureFights
    .filter(f => f.result === 'victory')
    .filter((f): f is FightRecord & { xp: number } => f.xp !== null)
  const bossLossXp = bossXpCaptureFights
    .filter(f => f.result === 'defeat')
    .filter((f): f is FightRecord & { xp: number } => f.xp !== null)
  return {
    boss_fights: bossFights.length,
    boss_win_rate: bossWins.length / bossFights.length,
    boss_avg_xp_per_fight: bossWinXp.length > 0
      ? bossWinXp.reduce((s, f) => s + f.xp, 0) / bossWinXp.length
      : null,
    boss_avg_xp_per_loss: bossLossXp.length > 0
      ? bossLossXp.reduce((s, f) => s + f.xp, 0) / bossLossXp.length
      : null,
  }
}

function computePvpFightsExcludingBoss(fights: FightRecord[]): FightRecord[] {
  return fights.filter(f => !isBossFight(f) && f.fight_type !== 'pve')
}

function computePveFightsExcludingBoss(fights: FightRecord[]): FightRecord[] {
  return fights.filter(f => f.fight_type === 'pve' && !isBossFight(f))
}

// ── Character-replacement exclusion (mirror of analyze-qa-stats.ts) ──
// A run that replaces the character mid-run (QA bot `created-after-*` actions)
// reads initial_max_hp on the OLD character and final_max_hp on the NEW one,
// so final drops sharply. Such runs must be excluded from HP/essence growth
// metrics because they mix two different characters (#696).

function isCharacterReplacedRun(r: RunRecord): boolean {
  if (typeof r.initial_max_hp === 'number' && typeof r.final_max_hp === 'number') {
    if (r.final_max_hp < r.initial_max_hp - 10) return true
  }
  if (typeof r.character_action === 'string' && r.character_action.startsWith('created-after-')) {
    if (r.replaced_character !== null && r.replaced_character !== undefined) {
      return true
    }
  }
  return false
}

function computeHpAnalysis(runs: RunRecord[]): HpAnalysis | null {
  const allRunsWithHpData = runs.filter(
    r => typeof r.initial_max_hp === 'number' && typeof r.final_max_hp === 'number'
  )
  const excludedRuns = allRunsWithHpData.filter(isCharacterReplacedRun)
  const runsWithHpData = allRunsWithHpData.filter(r => !isCharacterReplacedRun(r))
  if (runsWithHpData.length === 0) return null

  const avgInitialHp = runsWithHpData.reduce((s, r) => s + (r.initial_max_hp ?? 0), 0) / runsWithHpData.length
  const avgFinalHp = runsWithHpData.reduce((s, r) => s + (r.final_max_hp ?? 0), 0) / runsWithHpData.length
  const avgGrowth = runsWithHpData.reduce((s, r) => s + ((r.final_max_hp ?? 0) - (r.initial_max_hp ?? 0)), 0) / runsWithHpData.length

  return {
    avg_initial_max_hp: Math.round(avgInitialHp * 10) / 10,
    avg_final_max_hp: Math.round(avgFinalHp * 10) / 10,
    avg_hp_growth_per_run: Math.round(avgGrowth * 10) / 10,
    runs_with_hp_data: runsWithHpData.length,
    runs_excluded_by_character_replacement: excludedRuns.length,
  }
}

// ── Shop simulated affordability (mirror of analyze-qa-stats.ts #711/#1230) ──
// Real shop purchases are near-impossible for fresh/mid-game QA characters
// (prices 150/250/350 💎 vs avg ~14 💎), so avg_shop_spent stays null and the
// economic balance is blind. We simulate rational purchases from the observed
// offer pool + essence_before: a run "would purchase" when it can afford the
// cheapest offer WITHIN its cohort budget (#1230 — the shared rule lives in
// qa-bot-helpers so the bot and the analyzer can never drift apart).

interface ShopFunnel {
  shop_visits: number
  shop_locked_runs: number
  no_offer_runs: number
  unaffordable_runs: number
  affordable_runs: number
  purchasable_within_budget_runs: number
}

interface ShopSimulatedAnalysis extends ShopFunnel {
  runs_with_shop_data: number
  avg_essence_before: number | null
  avg_offer_price: number | null
  min_offer_price: number | null
  max_offer_price: number | null
  offer_rarity_distribution: Record<string, number>
  affordable_offer_count: number
  avg_affordable_offer_count: number | null
  would_purchase_runs: number
  simulated_purchase_rate: number | null
  budget_limited_runs: number
  funnel: ShopFunnel
}

function hasShopResult(r: RunRecord): boolean {
  return r.shop != null || r.shop_data != null
}

function computeShopPricePointCells(runsWithOffers: RunRecord[]): ShopPricePointCell[] {
  return SHOP_PRICE_POINTS.map(price => {
    const relevant = runsWithOffers.filter(r => (r.shop_data?.offers ?? []).some(o => o.price === price))
    const purchases = relevant.filter(r => {
      if (r.shop?.purchased !== true) return false
      const purchasedIndex = r.shop_data?.purchased_offer
      if (typeof purchasedIndex !== 'number') return false
      return r.shop_data?.offers?.[purchasedIndex]?.price === price
    }).length
    const affordableRuns = relevant.filter(r => {
      const essenceBefore = r.shop?.essence_before ?? r.essence?.shop_before
      return typeof essenceBefore === 'number' && essenceBefore >= price
    }).length
    const budgetLimitedRuns = relevant.filter(r => r.shop_data?.budget_limited === true && r.shop_data?.budget_blocked_price === price).length
    const runs = relevant.length
    return {
      price,
      runs,
      purchases,
      purchase_rate: runs >= SHOP_PRICE_CELL_MIN_RUNS ? Math.round((purchases / runs) * 1000) / 1000 : null,
      budget_limited_runs: budgetLimitedRuns,
      affordable_runs: affordableRuns,
    }
  })
}

function computeShopFunnel(runs: RunRecord[]): ShopFunnel {
  const funnel: ShopFunnel = {
    shop_visits: 0,
    shop_locked_runs: 0,
    no_offer_runs: 0,
    unaffordable_runs: 0,
    affordable_runs: 0,
    purchasable_within_budget_runs: 0,
  }
  for (const r of runs) {
    if (!hasShopResult(r)) continue
    funnel.shop_visits++
    if (r.shop?.skipped === true) {
      funnel.shop_locked_runs++
      continue
    }
    const offers = r.shop_data?.offers ?? []
    if (r.shop?.visited === true && offers.length === 0) {
      funnel.no_offer_runs++
    }
    const prices = offers
      .map(o => o.price)
      .filter((p): p is number => typeof p === 'number')
    if (prices.length === 0) continue
    const essenceBefore = r.shop?.essence_before ?? r.essence?.shop_before
    if (typeof essenceBefore !== 'number') continue
    if (essenceBefore < Math.min(...prices)) {
      funnel.unaffordable_runs++
      continue
    }
    funnel.affordable_runs++
    const budget = resolveRunCohort(r)?.essence_budget ?? null
    if (prices.some(p => p <= essenceBefore && isPurchaseWithinBudget(p, budget))) {
      funnel.purchasable_within_budget_runs++
    }
  }
  return funnel
}

function computeShopSimulatedAnalysis(runs: RunRecord[]): ShopSimulatedAnalysis | null {
  const runsWithShopData = runs.filter(
    (r): r is RunRecord & { shop_data: { offers: Array<{ name: string; rarity?: string | null; price: number | null }> } } =>
      r.shop_data?.offers != null && r.shop_data.offers.length > 0
  )
  if (runsWithShopData.length === 0) return null

  const recentOfferPrices = runs
    .slice(-RECENT_WINDOW_RUNS_MIRROR)
    .flatMap(r => (r.shop_data?.offers ?? []).map(o => o.price))
    .filter((p): p is number => typeof p === 'number')
  const rarityDist: Record<string, number> = {}
  let affordableTotal = 0
  let wouldPurchaseRuns = 0
  let budgetLimitedRuns = 0
  let essenceSum = 0
  let essenceCount = 0

  for (const r of runsWithShopData) {
    const offers = r.shop_data.offers
    const prices = offers
      .map(o => o.price)
      .filter((p): p is number => typeof p === 'number')

    for (const o of offers) {
      if (o.rarity && typeof o.rarity === 'string' && o.rarity.trim() !== '') {
        const key = o.rarity.toLowerCase()
        rarityDist[key] = (rarityDist[key] || 0) + 1
      }
    }

    const essenceBefore = r.shop?.essence_before ?? r.essence?.shop_before
    const budget = resolveRunCohort(r)?.essence_budget ?? null
    if (typeof essenceBefore === 'number') {
      essenceSum += essenceBefore
      essenceCount++
      affordableTotal += prices.filter(p => p <= essenceBefore).length
      const purchasable = prices.filter(p => p <= essenceBefore && isPurchaseWithinBudget(p, budget))
      if (purchasable.length > 0) {
        wouldPurchaseRuns++
      } else if (typeof budget === 'number' && prices.some(p => p <= essenceBefore)) {
        budgetLimitedRuns++
      }
    }
  }

  const funnel = computeShopFunnel(runs.filter(hasShopResult))

  return {
    ...funnel,
    funnel,
    runs_with_shop_data: runsWithShopData.length,
    avg_essence_before: essenceCount > 0 ? Math.round((essenceSum / essenceCount) * 100) / 100 : null,
    avg_offer_price: recentOfferPrices.length > 0
      ? Math.round((recentOfferPrices.reduce((s, p) => s + p, 0) / recentOfferPrices.length) * 100) / 100
      : null,
    min_offer_price: recentOfferPrices.length > 0 ? Math.min(...recentOfferPrices) : null,
    max_offer_price: recentOfferPrices.length > 0 ? Math.max(...recentOfferPrices) : null,
    offer_rarity_distribution: rarityDist,
    affordable_offer_count: affordableTotal,
    avg_affordable_offer_count: essenceCount > 0
      ? Math.round((affordableTotal / essenceCount) * 100) / 100
      : null,
    would_purchase_runs: wouldPurchaseRuns,
    simulated_purchase_rate: Math.round((wouldPurchaseRuns / runsWithShopData.length) * 1000) / 1000,
    budget_limited_runs: budgetLimitedRuns,
  }
}

// ── Shop real purchase analysis (mirror of analyze-qa-stats.ts #1229/#1230) ──
// Runs already carry the real purchase outcome (shop.purchased, shop.cost,
// shop.item_rarity, shop_data.purchased_offer); the analyzer previously ignored
// them and drove pricing decisions from the simulated affordability proxy alone.
// #1230 adds the per-cohort breakdown: the single hoarding profile saturated the
// rate, so each QA cohort now reports its own rate and its budget-blocked runs.

interface ShopBudgetGeneration {
  essence_budget: number | null
  runs: number
}

interface ShopPricePointCell {
  price: number
  runs: number
  purchases: number
  purchase_rate: number | null
  budget_limited_runs: number
  affordable_runs: number
}

interface ShopCohortAnalysis extends ShopFunnel {
  cohort: string
  essence_budget: number | null
  budget_generations: ShopBudgetGeneration[]
  runs_with_shop_data: number
  runs_with_purchase: number
  real_purchase_rate: number | null
  budget_limited_runs: number
  avg_essence_before: number | null
  min_offer_price: number | null
  cheapest_offer_share: number | null
  price_points: ShopPricePointCell[]
  funnel: ShopFunnel
}

interface ShopRealAnalysis extends ShopFunnel {
  runs_with_shop_data: number
  runs_with_purchase: number
  real_purchase_rate: number | null
  avg_purchase_cost: number | null
  purchase_rarity_distribution: Record<string, number>
  cheapest_offer_share: number | null
  budget_limited_runs: number
  cohorts: ShopCohortAnalysis[]
  price_points: ShopPricePointCell[]
  funnel: ShopFunnel
}

const REAL_SHOP_MIN_RUNS = 10
const SHOP_PRICE_POINTS = [30, 50, 58, 88] as const
const SHOP_PRICE_CELL_MIN_RUNS = 10
const SHOP_COHORT_DIVERGENCE_PTS = 30

function computeShopRealAnalysis(runs: RunRecord[]): ShopRealAnalysis | null {
  const runsWithShopData = runs.filter(
    (r): r is RunRecord & { shop_data: { offers: Array<{ name: string; rarity?: string | null; price: number | null }> } } =>
      r.shop_data?.offers != null && r.shop_data.offers.length > 0
  )
  if (runsWithShopData.length === 0) return null

  const purchasedRuns = runsWithShopData.filter(r => r.shop?.purchased === true)
  const costValues = purchasedRuns
    .map(r => r.shop?.cost)
    .filter((c): c is number => typeof c === 'number')

  const rarityDist: Record<string, number> = {}
  for (const r of purchasedRuns) {
    const rarity = r.shop?.item_rarity
    if (rarity && typeof rarity === 'string' && rarity.trim() !== '') {
      const key = rarity.toLowerCase()
      rarityDist[key] = (rarityDist[key] || 0) + 1
    }
  }

  const purchasesWithIndex = purchasedRuns.filter(r => typeof r.shop_data.purchased_offer === 'number')
  const cheapestPurchases = purchasesWithIndex.filter(r => r.shop_data.purchased_offer === 0)

  const budgetLimitedRuns = runsWithShopData.filter(r => r.shop_data?.budget_limited === true).length

  const shopResultRuns = runs.filter(hasShopResult)
  const recentRunSet = new Set(runs.slice(-RECENT_WINDOW_RUNS_MIRROR))
  const cohortGroups = new Map<string, RunRecord[]>()
  for (const r of shopResultRuns) {
    const name = resolveRunCohort(r)?.name ?? 'unsegmented'
    const group = cohortGroups.get(name)
    if (group) group.push(r)
    else cohortGroups.set(name, [r])
  }
  const cohorts: ShopCohortAnalysis[] = [...cohortGroups.entries()]
    .map(([name, group]) => {
      const groupWithOffers = group.filter(r => (r.shop_data?.offers?.length ?? 0) > 0)
      const purchased = groupWithOffers.filter(r => r.shop?.purchased === true).length
      const prices = groupWithOffers
        .filter(r => recentRunSet.has(r))
        .flatMap(r => (r.shop_data?.offers ?? []).map(o => o.price))
        .filter((p): p is number => typeof p === 'number')
      const essences = groupWithOffers
        .map(r => r.shop?.essence_before ?? r.essence?.shop_before)
        .filter((e): e is number => typeof e === 'number')
      const funnel = computeShopFunnel(group)
      const budgetGenerations = new Map<number | null, number>()
      for (const r of group) {
        const budget = resolveRunCohort(r)?.essence_budget ?? null
        budgetGenerations.set(budget, (budgetGenerations.get(budget) ?? 0) + 1)
      }
      const budget_generations: ShopBudgetGeneration[] = [...budgetGenerations.entries()]
        .map(([essence_budget, runs]) => ({ essence_budget, runs }))
      const lastRun = group[group.length - 1]
      const cheapestPurchases = groupWithOffers.filter(
        r => r.shop?.purchased === true && r.shop_data?.purchased_offer === 0
      ).length
      const indexedPurchases = groupWithOffers.filter(
        r => r.shop?.purchased === true && typeof r.shop_data?.purchased_offer === 'number'
      ).length
      const budgetLimitedRunsByPrice = group.filter(r => typeof r.shop_data?.budget_blocked_price === 'number').length
      return {
        cohort: name,
        essence_budget: lastRun ? resolveRunCohort(lastRun)?.essence_budget ?? null : null,
        budget_generations,
        runs_with_shop_data: groupWithOffers.length,
        runs_with_purchase: purchased,
        real_purchase_rate: groupWithOffers.length > 0
          ? Math.round((purchased / groupWithOffers.length) * 1000) / 1000
          : null,
        budget_limited_runs: budgetLimitedRunsByPrice > 0
          ? budgetLimitedRunsByPrice
          : group.filter(r => r.shop_data?.budget_limited === true).length,
        avg_essence_before: essences.length > 0
          ? Math.round((essences.reduce((s, e) => s + e, 0) / essences.length) * 100) / 100
          : null,
        min_offer_price: prices.length > 0 ? Math.min(...prices) : null,
        cheapest_offer_share: indexedPurchases > 0
          ? Math.round((cheapestPurchases / indexedPurchases) * 1000) / 1000
          : null,
        price_points: computeShopPricePointCells(groupWithOffers),
        ...funnel,
        funnel,
      }
    })
    .sort((a, b) => a.cohort.localeCompare(b.cohort))

  const funnel = computeShopFunnel(shopResultRuns)
  const aggregateBudgetLimitedRuns = cohorts.reduce((s, c) => s + c.budget_limited_runs, 0)

  return {
    ...funnel,
    funnel,
    runs_with_shop_data: runsWithShopData.length,
    runs_with_purchase: purchasedRuns.length,
    real_purchase_rate: Math.round((purchasedRuns.length / runsWithShopData.length) * 1000) / 1000,
    avg_purchase_cost: costValues.length > 0
      ? Math.round((costValues.reduce((s, c) => s + c, 0) / costValues.length) * 100) / 100
      : null,
    purchase_rarity_distribution: rarityDist,
    cheapest_offer_share: purchasesWithIndex.length > 0
      ? Math.round((cheapestPurchases.length / purchasesWithIndex.length) * 1000) / 1000
      : null,
    budget_limited_runs: aggregateBudgetLimitedRuns > 0 ? aggregateBudgetLimitedRuns : budgetLimitedRuns,
    cohorts,
    price_points: computeShopPricePointCells(runsWithShopData),
  }
}

function shopRealSuggestions(real: ShopRealAnalysis | null): string[] {
  const out: string[] = []
  if (!real || real.runs_with_shop_data < REAL_SHOP_MIN_RUNS || real.real_purchase_rate === null) return out
  const unsegmentedRuns = real.cohorts.find(c => c.cohort === 'unsegmented')?.runs_with_shop_data ?? 0
  const segmentedRuns = real.runs_with_shop_data - unsegmentedRuns
  const measurementPending = unsegmentedRuns > real.runs_with_shop_data / 2 || segmentedRuns < REAL_SHOP_MIN_RUNS
  const segmentedCohorts = real.cohorts.filter(c => c.cohort !== 'unsegmented')
  const segmentedCheapestShares = segmentedCohorts
    .map(c => c.cheapest_offer_share)
    .filter((share): share is number => share !== null)
  const segmentedCheapestOnly = segmentedCheapestShares.length > 0
    && segmentedCheapestShares.every(share => share >= 0.95)
  const globalCheapestOnly = real.cheapest_offer_share !== null && real.cheapest_offer_share >= 0.95
  const cheapestOnly = globalCheapestOnly && segmentedCheapestOnly
  const cheapestPending = globalCheapestOnly && !segmentedCheapestOnly
  const ratePct = (real.real_purchase_rate * 100).toFixed(0)
  const measurementPendingReasons: string[] = []
  if (unsegmentedRuns > real.runs_with_shop_data / 2) {
    measurementPendingReasons.push(`${unsegmentedRuns} unsegmented run(s) out of ${real.runs_with_shop_data}`)
  }
  if (segmentedRuns < REAL_SHOP_MIN_RUNS) {
    measurementPendingReasons.push(`${segmentedRuns} segmented run(s) below REAL_SHOP_MIN_RUNS=${REAL_SHOP_MIN_RUNS}`)
  }
  const pendingReasons = [...measurementPendingReasons]
  if (cheapestPending) {
    pendingReasons.push(`the global cheapest-offer share (${(real.cheapest_offer_share! * 100).toFixed(0)}%) is not yet confirmed by segmented cohorts`)
  }
  const cohortEssence = segmentedCohorts.filter(
    (c): c is ShopCohortAnalysis & { avg_essence_before: number } => c.avg_essence_before !== null
  )
  const cohortEssenceRuns = cohortEssence.reduce((s, c) => s + c.runs_with_shop_data, 0)
  const avgEssenceBefore = cohortEssenceRuns > 0
    ? cohortEssence.reduce((s, c) => s + c.avg_essence_before * c.runs_with_shop_data, 0) / cohortEssenceRuns
    : null
  const avgPurchaseCost = real.avg_purchase_cost
  const essenceCostRatio = avgEssenceBefore !== null && avgPurchaseCost !== null && avgPurchaseCost > 0
    ? Math.round((avgEssenceBefore / avgPurchaseCost) * 10) / 10
    : null

  const freshCohort = real.cohorts.find(c => c.cohort === 'QA-FRESH')
  const freshFunnel = freshCohort?.funnel
  const freshOutOfReach = freshCohort !== undefined && freshFunnel !== undefined
    && freshCohort.runs_with_purchase === 0
    && (freshFunnel.unaffordable_runs > 0 || freshFunnel.shop_locked_runs > 0)

  if (freshOutOfReach && freshCohort !== undefined && freshFunnel !== undefined) {
    if (freshFunnel.unaffordable_runs > 0) {
      const lockedDetail = freshFunnel.shop_locked_runs > 0 ? `, ${freshFunnel.shop_locked_runs} locked` : ''
      out.push(`QA-FRESH funnel: shop hors de portée à ce stade (${freshFunnel.unaffordable_runs} runs sous le prix plancher) — ${freshFunnel.unaffordable_runs}/${freshFunnel.shop_visits} shop visit(s) below the cheapest offer${lockedDetail}; ${freshCohort.runs_with_purchase}/${freshCohort.runs_with_shop_data} purchase(s). The aggregate rate carries no price signal until this cohort can reach the cheapest offer.`)
    } else {
      out.push(`QA-FRESH funnel: ${freshFunnel.shop_locked_runs} run(s) locked by shopUnlockLevel (${freshFunnel.shop_visits} shop visit(s), ${freshCohort.runs_with_purchase}/${freshCohort.runs_with_shop_data} purchase(s)). Wait for fresh runs above the gate before reading a price signal.`)
    }
  } else if (real.real_purchase_rate < 0.1) {
    out.push(`${measurementPending ? '[insufficiently segmented] ' : ''}Real shop purchase rate is ${ratePct}% (${real.runs_with_purchase}/${real.runs_with_shop_data} runs). Consider lowering SHOP_OFFERS prices.`)
  } else if (real.real_purchase_rate > 0.6 && (measurementPending || cheapestPending)) {
    const pendingClosing = measurementPending
      ? 'The rate is carried by the legacy hoarding character; no price action until fresh segmented runs exist.'
      : 'The cheapest-offer concentration is carried by unsegmented runs; no price action until segmented runs confirm it.'
    out.push(`Real shop purchase rate is ${ratePct}% (${real.runs_with_purchase}/${real.runs_with_shop_data} runs) — measurement pending: ${pendingReasons.join('; ')}. ${pendingClosing} [insufficiently segmented]`)
  } else if (real.real_purchase_rate > 0.6 && !cheapestOnly) {
    out.push(`${measurementPending ? '[insufficiently segmented] ' : ''}Real shop purchase rate is ${ratePct}% (${real.runs_with_purchase}/${real.runs_with_shop_data} runs) — offers are trivially affordable. Consider raising SHOP_OFFERS prices.`)
  }
  if (cheapestOnly && !freshOutOfReach && avgEssenceBefore !== null) {
    out.push(`Real shop purchases target the cheapest offer (share ${(real.cheapest_offer_share! * 100).toFixed(0)}%) — available essence${avgEssenceBefore !== null ? ` (avg ${avgEssenceBefore.toFixed(0)} 💎)` : ''} is ${essenceCostRatio !== null ? `~${essenceCostRatio.toFixed(1)}× ` : ''}the purchased offer cost (avg ${avgPurchaseCost?.toFixed(0) ?? 'n/a'} 💎): hoarding / offer-structure, not a price signal. A uniform price increase will not change the behaviour; calibrate on cost relative to essence, not the raw purchase rate.`)
  }

  for (const cohort of segmentedCohorts) {
    for (const cell of cohort.price_points.filter(c => c.runs >= SHOP_PRICE_CELL_MIN_RUNS)) {
      const rate = cell.purchase_rate
      if (rate === null) continue
      const label = `${cohort.cohort} @ ${cell.price}💎 (${cell.purchases}/${cell.runs}, n=${cell.runs})`
      if (rate < 0.1) out.push(`Shop cell ${label}: purchase rate ${(rate * 100).toFixed(0)}% — consider lowering this price point.`)
      else if (rate > 0.6) out.push(`Shop cell ${label}: purchase rate ${(rate * 100).toFixed(0)}% — consider raising this price point.`)
    }
  }

  const cohortsWithRates = segmentedCohorts
    .map(cohort => ({ cohort, rate: cohort.real_purchase_rate }))
    .filter((entry): entry is { cohort: ShopCohortAnalysis; rate: number } =>
      entry.rate !== null && entry.cohort.runs_with_shop_data >= SHOP_PRICE_CELL_MIN_RUNS)
  if (cohortsWithRates.length >= 2) {
    const rates = cohortsWithRates.map(e => e.rate)
    const spread = Math.max(...rates) - Math.min(...rates)
    if (spread * 100 > SHOP_COHORT_DIVERGENCE_PTS) {
      const diverging = cohortsWithRates.map(e => `${e.cohort.cohort} ${(e.rate * 100).toFixed(0)}% (n=${e.cohort.runs_with_shop_data})`).join(', ')
      const hasInaccessibleCohort = cohortsWithRates.some(e => e.cohort.funnel.unaffordable_runs > 0 || e.cohort.funnel.shop_locked_runs > 0)
      if (hasInaccessibleCohort) {
        out.push(`Shop cohort divergence ${Math.round(spread * 100)} pts [${diverging}] — divergence explained by accessibility (locked/unaffordable runs present), likely a faucet issue, not a price signal.`)
      } else {
        out.push(`Shop cohort divergence ${Math.round(spread * 100)} pts [${diverging}] — exceeds ${SHOP_COHORT_DIVERGENCE_PTS} pts without accessibility explanation. Investigate segmentation before acting on price.`)
      }
    }
  }

  if (real.budget_limited_runs > 0) {
    out.push(`QA cohort budgets blocked ${real.budget_limited_runs}/${real.runs_with_shop_data} shop runs — that is the price signal. Read the cohorts before acting on the raw rate.`)
  }
  return out
}

// ── Recent-window alert helpers (mirror of analyze-qa-stats.ts #730) ──
// Issues/suggestions must be computed on a recent window: the all-time
// cumulative rate stays in the report, but stale eras (pre-fix runs) must not
// keep triggering the same false-positive alerts forever.

const RECENT_WINDOW_RUNS = 30
const RECENT_IDLE_RUNS = 15

// Real character stat keys (short labels parsed from the arena panel). The
// structured parse can also capture non-stat counters (e.g. 'fights' from the
// PvE panel) which must not be compared against STATS.MIN_VALUE/MAX_VALUE.
const STAT_KEYS = new Set(['str', 'vit', 'dex', 'luk', 'int', 'foc'])

function isErrorRun(r: RunRecord): boolean {
  return !!r.errors && r.errors.length > 0 && (!r.fights || r.fights.length === 0)
}

function isHalfwayRun(r: RunRecord): boolean {
  return !!r.fights && r.fights.length > 0 && !!r.errors && r.errors.length > 0
}

function computeRecentErrorCounts(
  runs: RunRecord[],
  windowSize = RECENT_WINDOW_RUNS,
): { recent_runs: number; error_runs: number; halfway_runs: number } {
  const recent = runs.slice(-windowSize)
  return {
    recent_runs: recent.length,
    error_runs: recent.filter(isErrorRun).length,
    halfway_runs: recent.filter(isHalfwayRun).length,
  }
}

function collectIdleFights(runs: RunRecord[]): IdleFightRecord[] {
  const fights: IdleFightRecord[] = []
  for (const r of runs) {
    if (r.idle_fights && r.idle_fights.length > 0) {
      fights.push(...r.idle_fights)
    } else if (r.idle_runner?.xp_events?.length) {
      for (const evt of r.idle_runner.xp_events) {
        fights.push({
          result: evt.result?.toUpperCase().includes('VICTORY') ? 'victory' : 'defeat',
          xp: evt.xp ?? null,
          essence: null,
          monster: evt.monster ?? null,
        })
      }
    }
  }
  return fights
}

function computeRecentIdleWinRate(runsWithIdleData: RunRecord[], windowSize = RECENT_IDLE_RUNS): number | null {
  const recentFights = collectIdleFights(runsWithIdleData.slice(-windowSize))
  if (recentFights.length === 0) return null
  return recentFights.filter(f => f.result === 'victory').length / recentFights.length
}

function isStatKey(key: string): boolean {
  return STAT_KEYS.has(key)
}

// ── Win-rate trend alert helpers (mirror of analyze-qa-stats.ts #1229) ──
// With fightsPerRun: 1, last_3 = 3 fights and last_5 = 5 fights: the run-count
// guards alone produced false-positive declining/swing alerts on tiny combat
// windows. Trend alerts now also require MIN_TREND_FIGHTS fights in the window.

const MIN_TREND_FIGHTS = 10

interface TrendWindowMirror {
  label: string
  count: number
  fights_count: number
  win_rate: number
}

function computeTrendWindowMirror(runs: RunRecord[], count: number, label: string): TrendWindowMirror | null {
  const window = runs.slice(-count)
  if (window.length === 0) return null
  const fights = window.flatMap(r => r.fights)
  const wins = fights.filter(f => f.result === 'victory')
  return {
    label,
    count: window.length,
    fights_count: fights.length,
    win_rate: fights.length > 0 ? wins.length / fights.length : 0,
  }
}

function computeWinRateTrendAlerts(runs: RunRecord[]): string[] {
  const alerts: string[] = []
  const allTime = computeTrendWindowMirror(runs, runs.length, 'all_time')
  const last5 = computeTrendWindowMirror(runs, 5, 'last_5')
  if (allTime && last5 && last5.count >= 3 && last5.fights_count >= MIN_TREND_FIGHTS) {
    if (last5.win_rate > allTime.win_rate + 0.15) alerts.push('improving')
    if (last5.win_rate < allTime.win_rate - 0.15) alerts.push('declining')
  }
  const last3 = computeTrendWindowMirror(runs, 3, 'last_3')
  if (allTime && last3 && last3.count >= 2 && last3.fights_count >= MIN_TREND_FIGHTS) {
    const swing = last3.win_rate - allTime.win_rate
    if (swing > 0.2) alerts.push('surged')
    else if (swing < -0.2) alerts.push('dropped')
  }
  return alerts
}

// ── Tests ──

describe('QA PvE Analysis', () => {
  describe('computePveMonsters', () => {
    it('returns empty object when no PvE fights exist', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pvp' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pvp' },
      ]
      expect(computePveMonsters(fights)).toEqual({})
    })

    it('aggregates monster names from PvE fights', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Ogre' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
      ]
      expect(computePveMonsters(fights)).toEqual({ Goblin: 2, Ogre: 1 })
    })

    it('ignores PvE fights with null monster_name', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: null },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Ogre' },
      ]
      expect(computePveMonsters(fights)).toEqual({ Goblin: 1, Ogre: 1 })
    })

    it('ignores PvP fights even if they have monster_name', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pvp', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Ogre' },
      ]
      expect(computePveMonsters(fights)).toEqual({ Ogre: 1 })
    })

    it('trims whitespace from monster names', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: '  Goblin  ' },
      ]
      const result = computePveMonsters(fights)
      expect(result).toEqual({ Goblin: 1 })
    })

    it('handles empty fights array', () => {
      expect(computePveMonsters([])).toEqual({})
    })
  })

  describe('computePveWinRate', () => {
    it('returns 0 for no PvE fights', () => {
      expect(computePveWinRate([])).toBe(0)
    })

    it('calculates correct win rate', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'defeat', xp: 25, fight_duration_ms: 3000, fight_type: 'pve', monster_name: 'Ogre' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Wraith' },
      ]
      expect(computePveWinRate(fights)).toBeCloseTo(2 / 3, 5)
    })

    it('returns 1.0 for all wins', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Ogre' },
      ]
      expect(computePveWinRate(fights)).toBe(1.0)
    })

    it('returns 0 for all losses', () => {
      const fights: FightRecord[] = [
        { result: 'defeat', xp: 25, fight_duration_ms: 3000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'defeat', xp: 25, fight_duration_ms: 3000, fight_type: 'pve', monster_name: 'Ogre' },
      ]
      expect(computePveWinRate(fights)).toBe(0)
    })

    it('counts draws as non-wins', () => {
      const fights: FightRecord[] = [
        { result: 'draw', xp: 50, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Ogre' },
      ]
      expect(computePveWinRate(fights)).toBe(0.5)
    })
  })
})

describe('QA PvE→Boss Shift Analysis (#705)', () => {
  describe('computePveShiftedRuns', () => {
    it('returns empty when no run reports pve_data.pve_shifted', () => {
      const runs: RunRecord[] = [
        { date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [] },
        { date: '2026-08-16', run: 'r2', character: 'B', fights: [], errors: [], pve_data: { fights: 0, wins: 0, xp_total: 0, monsters_faced: [] } },
      ]
      expect(computePveShiftedRuns(runs)).toHaveLength(0)
    })

    it('returns runs where pve_data.pve_shifted is true (PvE mode = locked boss)', () => {
      const runs: RunRecord[] = [
        { date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [], pve_data: { fights: 0, wins: 0, xp_total: 0, monsters_faced: [], pve_shifted: true, boss_locked_level: 30 } },
        { date: '2026-08-16', run: 'r2', character: 'B', fights: [], errors: [], pve_data: { fights: 0, wins: 0, xp_total: 0, monsters_faced: [] } },
      ]
      expect(computePveShiftedRuns(runs)).toHaveLength(1)
    })
  })

  describe('computeBossFightStats', () => {
    it('returns zeros/null when no boss fights exist', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pvp' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
      ]
      expect(computeBossFightStats(fights)).toEqual({
        boss_fights: 0,
        boss_win_rate: null,
        boss_avg_xp_per_fight: null,
        boss_avg_xp_per_loss: null,
      })
    })

    it('aggregates boss wins and losses separately (#1312)', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 360, fight_duration_ms: 20000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' },
      ]
      const stats = computeBossFightStats(fights)
      expect(stats.boss_fights).toBe(2)
      expect(stats.boss_win_rate).toBeCloseTo(0.5, 5)
      expect(stats.boss_avg_xp_per_fight).toBe(360)
      expect(stats.boss_avg_xp_per_loss).toBe(0)
    })

    it('ignores non-boss fights entirely', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 360, fight_duration_ms: 20000, fight_type: 'boss', monster_name: 'VOID TITAN' },
      ]
      const stats = computeBossFightStats(fights)
      expect(stats.boss_fights).toBe(1)
      expect(stats.boss_avg_xp_per_fight).toBe(360)
    })
  })

  describe('computePvpFightsExcludingBoss', () => {
    it('excludes boss fights from the PvP bucket', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pvp' },
        { result: 'victory', xp: 360, fight_duration_ms: 20000, fight_type: 'boss', monster_name: 'VOID TITAN' },
      ]
      const pvp = computePvpFightsExcludingBoss(fights)
      expect(pvp).toHaveLength(1)
      expect(pvp[0].fight_type).toBe('pvp')
    })

    it('keeps legacy fights without fight_type in the PvP bucket', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000 },
        { result: 'victory', xp: 360, fight_duration_ms: 20000, fight_type: 'boss', monster_name: 'VOID TITAN' },
      ]
      expect(computePvpFightsExcludingBoss(fights)).toHaveLength(1)
    })
  })

  describe('VOID TITAN classified as boss even with fight_type pve (#863)', () => {
    it('counts VOID TITAN pve fights as boss (OR) and excludes them from pve', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'defeat', xp: 895, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: null, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' },
      ]
      expect(computeBossFightStats(fights).boss_fights).toBe(2)
      expect(computePveFightsExcludingBoss(fights)).toHaveLength(3)
      expect(computePveMonsters(fights)).toEqual({ Goblin: 3 })
      expect(computePvpFightsExcludingBoss(fights)).toHaveLength(0)
    })

    it('5 consecutive VOID TITAN defeats → boss 5 with 0% WR, pve filté', () => {
      const fights: FightRecord[] = Array.from({ length: 5 }, () => ({
        result: 'defeat' as const,
        xp: 894,
        fight_duration_ms: 30000,
        fight_type: 'pve' as const,
        monster_name: 'VOID TITAN' as const,
      }))
      const allFights: FightRecord[] = [
        ...Array.from({ length: 19 }, () => ({
          result: 'victory' as const,
          xp: 100,
          fight_duration_ms: 5000,
          fight_type: 'pve' as const,
          monster_name: 'Goblin' as const,
        })),
        ...fights,
      ]
      expect(computeBossFightStats(allFights).boss_fights).toBe(5)
      expect(computeBossFightStats(allFights).boss_win_rate).toBe(0)
      expect(computePveFightsExcludingBoss(allFights)).toHaveLength(19)
    })

    it('serie sans VOID TITAN inchangée', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Goblin' },
        { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'Ogre' },
      ]
      expect(computeBossFightStats(fights).boss_fights).toBe(0)
      expect(computePveFightsExcludingBoss(fights)).toHaveLength(2)
    })

    it('fight_type boss sans VOID TITAN still counted as boss', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 360, fight_duration_ms: 20000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' },
      ]
      expect(computeBossFightStats(fights).boss_fights).toBe(2)
    })
  })
})

describe('QA Boss Data Freshness (#1323)', () => {
  const NOW = new Date('2026-10-26T12:00:00Z')

  function collectBossRunDates(runs: RunRecord[]): string[] {
    return runs
      .filter(r => r.fights.some(isBossFight))
      .map(r => r.date)
  }

  it('flags boss metrics frozen when the last boss fight is 20 days old', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-10-06T10:00:00Z', run: 'r1', character: 'QA-PERSIST', errors: [],
        fights: [
          { result: 'defeat', xp: 100, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        ],
      },
      {
        date: '2026-10-25T10:00:00Z', run: 'r2', character: 'QA-PERSIST', errors: [],
        fights: [
          { result: 'victory', xp: 100, fight_duration_ms: 5000, fight_type: 'pvp' },
        ],
      },
    ]
    const freshness = computeBossDataFreshness(collectBossRunDates(runs), NOW)
    expect(freshness.boss_last_fight_at).toBe('2026-10-06T10:00:00.000Z')
    expect(freshness.boss_data_stale).toBe(true)
    expect(buildBossDataStaleIssue(freshness, NOW)).toBe(
      'Boss metrics frozen since 2026-10-06 (20 days) — do not use for balance'
    )
  })

  it('does not flag recent boss data', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-10-21T12:00:00Z', run: 'r1', character: 'QA-PERSIST', errors: [],
        fights: [
          { result: 'defeat', xp: 100, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        ],
      },
    ]
    const freshness = computeBossDataFreshness(collectBossRunDates(runs), NOW)
    expect(freshness.boss_data_stale).toBe(false)
    expect(buildBossDataStaleIssue(freshness, NOW)).toBeNull()
  })

  it('keeps data live up to the exclusive staleness threshold', () => {
    const atThreshold = new Date(NOW.getTime() - BOSS_DATA_STALE_DAYS * 24 * 60 * 60 * 1000).toISOString()
    const freshness = computeBossDataFreshness([atThreshold], NOW)
    expect(BOSS_DATA_STALE_DAYS).toBe(14)
    expect(freshness.boss_data_stale).toBe(false)
  })

  it('returns null and false when no boss fight was ever recorded', () => {
    expect(computeBossDataFreshness([], NOW)).toEqual({
      boss_last_fight_at: null,
      boss_data_stale: false,
    })
    expect(buildBossDataStaleIssue({ boss_last_fight_at: null, boss_data_stale: false }, NOW)).toBeNull()
  })

  it('ignores unparseable run dates instead of throwing', () => {
    const freshness = computeBossDataFreshness(['not-a-date'], NOW)
    expect(freshness.boss_last_fight_at).toBeNull()
    expect(freshness.boss_data_stale).toBe(false)
  })

  it('exposes the freshness fields and the stale warning in the analyzer', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('boss_last_fight_at')
    expect(source).toContain('boss_data_stale')
    expect(source).toContain('buildBossDataStaleIssue')
  })
})

describe('QA Boss Attunement Aggregate (#1906)', () => {
  const makeAttunementRun = (fights: FightRecord[]): QARunRecord => ({
    run: 'attune-run',
    character: 'QA-ATTUNE',
    date: '2026-12-03T00:00:00Z',
    initial_level: 30,
    final_stats: { level: 30, xp: 0, wins: 0, losses: 0 },
    fights,
    errors: [],
  } as unknown as QARunRecord)

  it('moyenne les combats boss portant une valeur', () => {
    const report = analyze([
      makeAttunementRun([
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN', boss_attunement_pct: 10 },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN', boss_attunement_pct: 20 },
      ]),
    ])
    expect(report.pve_analysis?.boss_fights).toBe(2)
    expect(report.pve_analysis?.boss_avg_attunement_pct).toBe(15)
  })

  it('retourne null quand aucun combat boss ne porte de valeur', () => {
    const report = analyze([
      makeAttunementRun([
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN', boss_attunement_pct: null },
      ]),
    ])
    expect(report.pve_analysis?.boss_fights).toBe(2)
    expect(report.pve_analysis?.boss_avg_attunement_pct).toBeNull()
  })

  it('ignore les entrées nulles ou absentes parmi des valeurs numériques', () => {
    const report = analyze([
      makeAttunementRun([
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN', boss_attunement_pct: 5 },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN', boss_attunement_pct: null },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN', boss_attunement_pct: 15 },
      ]),
    ])
    expect(report.pve_analysis?.boss_fights).toBe(4)
    expect(report.pve_analysis?.boss_avg_attunement_pct).toBe(10)
  })
})

describe('QA Equipment Analysis', () => {
  it('returns null when no equipment data exists', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [] },
    ]
    expect(computeEquipmentAnalysis(runs)).toBeNull()
  })

  it('aggregates equipment from initial_equipment', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_equipment: [
          { slot: 'weapon', name: 'Iron Sword', rarity: 'common' },
          { slot: 'armor', name: 'Leather Armor', rarity: 'common' },
        ],
      },
    ]
    const result = computeEquipmentAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.runs_with_data).toBe(1)
    expect(result!.unique_item_count).toBe(2)
    expect(result!.item_names).toContain('Iron Sword')
    expect(result!.item_names).toContain('Leather Armor')
  })

  it('aggregates equipment from lootbox_equipment', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [],
        lootbox_equipment: [
          { slot: 'weapon', name: 'Steel Sword', rarity: 'rare' },
        ],
      },
    ]
    const result = computeEquipmentAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.runs_with_data).toBe(1)
    expect(result!.unique_item_count).toBe(1)
    expect(result!.item_names).toContain('Steel Sword')
  })

  it('combines both initial and lootbox equipment', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_equipment: [
          { slot: 'weapon', name: 'Iron Sword' },
        ],
        lootbox_equipment: [
          { slot: 'armor', name: 'Steel Armor' },
        ],
      },
    ]
    const result = computeEquipmentAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.unique_item_count).toBe(2)
    expect(result!.runs_with_data).toBe(2) // both initial and lootbox count as separate
  })

  it('deduplicates item names across runs', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_equipment: [
          { slot: 'weapon', name: 'Iron Sword' },
        ],
      },
      {
        date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [],
        initial_equipment: [
          { slot: 'weapon', name: 'Iron Sword' },
        ],
      },
    ]
    const result = computeEquipmentAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.unique_item_count).toBe(1)
    expect(result!.item_names).toEqual(['Iron Sword'])
  })

  it('handles runs with empty equipment arrays', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_equipment: [],
      },
      {
        date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [],
        lootbox_equipment: [
          { slot: 'weapon', name: 'Bronze Dagger' },
        ],
      },
    ]
    const result = computeEquipmentAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.runs_with_data).toBe(1)
    expect(result!.unique_item_count).toBe(1)
  })

  it('ignores null equipment fields', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_equipment: null,
        lootbox_equipment: null,
      },
    ]
    expect(computeEquipmentAnalysis(runs)).toBeNull()
  })
})

describe('QA Streak Analysis', () => {
  it('returns null when no streak data exists', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [] },
    ]
    expect(computeStreakAnalysis(runs)).toBeNull()
  })

  it('calculates average initial streak', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 2 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 4 },
      { date: '2026-01-03', run: 'r3', character: 'C3', fights: [], errors: [], initial_streak: 6 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_initial_streak).toBe(4)
    expect(result!.runs_with_data).toBe(3)
  })

  it('calculates average final streak from final_streak', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 2, final_streak: 3 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 4, final_streak: 5 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_initial_streak).toBe(3)
    expect(result!.avg_final_streak).toBe(4)
    expect(result!.runs_with_data).toBe(2)
  })

  it('falls back to lootbox_streak for final streak when final_streak is missing', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 2, lootbox_streak: 3 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 4, lootbox_streak: 6 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_final_streak).toBe(4.5)
    expect(result!.runs_with_data).toBe(2)
  })

  it('prefers final_streak over lootbox_streak', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_streak: 2, final_streak: 3, lootbox_streak: 5,
      },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_final_streak).toBe(3)
  })

  it('handles zero streak values', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 0, final_streak: 0 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 0, final_streak: 1 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_initial_streak).toBe(0)
    expect(result!.avg_final_streak).toBe(0.5)
  })

  it('handles mixed presence of streak data', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 3 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [] }, // no streak data
      { date: '2026-01-03', run: 'r3', character: 'C3', fights: [], errors: [], initial_streak: 5 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_initial_streak).toBe(4)
    expect(result!.runs_with_data).toBe(2)
  })

  it('returns null when all initial streak values are null/undefined', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: null },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: undefined },
    ]
    expect(computeStreakAnalysis(runs)).toBeNull()
  })

  it('segments streaks by cohort instead of averaging fresh and persistent together (#1319)', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'QA-FRESH', fights: [], errors: [],
        initial_streak: 0, final_streak: 0, character_type: 'fresh',
      },
      {
        date: '2026-01-02', run: 'r2', character: 'QA-PERSI', fights: [], errors: [],
        initial_streak: 5, final_streak: 5, character_type: 'persistent',
      },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_initial_streak).toBe(2.5)
    expect(result!.mixed_cohorts).toBe(true)
    const fresh = result!.cohorts.find(c => c.cohort === 'fresh')
    const persistent = result!.cohorts.find(c => c.cohort === 'persistent')
    expect(fresh!.runs_with_data).toBe(1)
    expect(fresh!.avg_initial_streak).toBe(0)
    expect(persistent!.runs_with_data).toBe(1)
    expect(persistent!.avg_initial_streak).toBe(5)
  })

  it('excludes created-after-* replaced-character runs from streak analysis (#1319)', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-01-01', run: 'r1', character: 'QA-PERSI', fights: [], errors: [],
        initial_streak: 2, final_streak: 3, character_type: 'persistent',
      },
      {
        date: '2026-01-02', run: 'r2', character: 'QA-PERSI', fights: [], errors: [],
        initial_streak: 0, final_streak: 4,
        character_action: 'created-after-exhausted-energy', replaced_character: 'QA-PERSI-4',
      },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.runs_excluded_by_character_replacement).toBe(1)
    expect(result!.runs_with_data).toBe(1)
    expect(result!.avg_initial_streak).toBe(2)
    expect(result!.cohorts.find(c => c.cohort === 'persistent')!.runs_with_data).toBe(1)
  })
})

describe('QA Streak Outlier Filtering (#924)', () => {
  it('excludes final_streak >365 hard cap (1509) from avg_final', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 0, final_streak: 0 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 1, final_streak: 1 },
      { date: '2026-01-03', run: 'r3', character: 'C3', fights: [], errors: [], initial_streak: 1, final_streak: 1509 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_final_streak).toBeCloseTo(0.5, 5)
    expect(result!.runs_with_data).toBe(2)
  })

  it('excludes initial_streak >365 hard cap from avg_initial but keeps final_streak', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 1400, final_streak: 2 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 1, final_streak: 1 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_initial_streak).toBe(1)
    expect(result!.avg_final_streak).toBeCloseTo(1.5, 5)
  })

  it('excludes final_streak <0 from avg_final', () => {
    const runs: RunRecord[] = [
      { date: '2026-01-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 0, final_streak: 0 },
      { date: '2026-01-02', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 1, final_streak: 1 },
      { date: '2026-01-03', run: 'r3', character: 'C3', fights: [], errors: [], initial_streak: 1, final_streak: -5 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_final_streak).toBeCloseTo(0.5, 5)
    expect(result!.runs_with_data).toBe(2)
  })

  it('replicates 06/09 audit: 104 runs with 73 and 1509 outliers → avg ~0.64 after filter', () => {
    const runs: RunRecord[] = [
      ...Array.from({ length: 49 }, (_, i) => ({ date: '2026-08-30', run: `r${i}`, character: 'QA-PERSI-4', fights: [], errors: [] as string[], initial_streak: 0, final_streak: 0 })),
      ...Array.from({ length: 49 }, (_, i) => ({ date: '2026-08-30', run: `r${49 + i}`, character: 'QA-PERSI-4', fights: [], errors: [] as string[], initial_streak: 1, final_streak: 1 })),
      { date: '2026-08-30', run: 'r98', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 2 },
      { date: '2026-08-30', run: 'r99', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 3 },
      { date: '2026-08-30', run: 'r100', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 4 },
      { date: '2026-08-30', run: 'r101', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 8 },
      { date: '2026-08-30', run: 'r102', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 73 },
      { date: '2026-08-30', run: 'r103', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 1509 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_final_streak).toBeCloseTo(0.64, 1)
    expect(result!.runs_with_data).toBe(102)
  })

  it('sigma filter excludes |z|>3 when N>=30 (73 outlier)', () => {
    const runs: RunRecord[] = [
      ...Array.from({ length: 30 }, (_, i) => ({ date: '2026-09-01', run: `r${i}`, character: 'QA-PERSI-6', fights: [], errors: [] as string[], initial_streak: 0, final_streak: i % 2 })),
      { date: '2026-08-30', run: 'r30', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 73 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_final_streak).toBeLessThan(2)
    expect(result!.runs_with_data).toBe(30)
  })

  it('does not sigma-filter when N<30 (73 kept)', () => {
    const runs: RunRecord[] = [
      { date: '2026-09-01', run: 'r1', character: 'C1', fights: [], errors: [], initial_streak: 0, final_streak: 0 },
      { date: '2026-09-01', run: 'r2', character: 'C2', fights: [], errors: [], initial_streak: 0, final_streak: 0 },
      { date: '2026-09-01', run: 'r3', character: 'C3', fights: [], errors: [], initial_streak: 0, final_streak: 0 },
      { date: '2026-09-01', run: 'r4', character: 'C4', fights: [], errors: [], initial_streak: 0, final_streak: 0 },
      { date: '2026-08-30', run: 'r5', character: 'QA-PERSI-4', fights: [], errors: [], initial_streak: 1, final_streak: 73 },
    ]
    const result = computeStreakAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.avg_final_streak).toBeCloseTo(14.6, 1)
    expect(result!.runs_with_data).toBe(5)
  })
})

describe('QA Level-Up Event Contract', () => {
  it('qa-bot.mjs binds levels_gained to the camelCase local (no ReferenceError shorthand)', () => {
    const source = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')
    // The fight-loop level-up event must emit the snake_case key the analyzer
    // expects (analyze-qa-stats.ts LevelUpEvent.levels_gained). A bare shorthand
    // `levels_gained,` would reference a non-existent variable (the local is
    // `levelsGained`) → ReferenceError that crashes every QA run on level-up (#630).
    expect(source).toContain('levels_gained: levelsGained,')
    expect(source).not.toMatch(/levels_gained,\s*\n/)
  })
})

describe('QA Bot Overlay Deadlock Contract', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  function requireAsyncFunction(name: string): string {
    const fn = extractAsyncFunction(qaBotSource, name)
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
    return fn
  }

  it('registers a locator handler for .inventory-overlay that force-closes it', () => {
    // Without this handler (unlike the level-up one) the inventory overlay can
    // stay open and intercept pointer events on Settings/Inventory (#637).
    expect(qaBotSource).toContain("page.addLocatorHandler(")
    expect(qaBotSource).toContain("page.locator('.inventory-overlay')")
    expect(qaBotSource).toContain('.inventory-close')
  })

  it('defines a dismissModals(page) helper that polls for overlay detach', () => {
    const fn = requireAsyncFunction('dismissModals')
    expect(fn).toContain("keyboard.press('Escape')")
    expect(fn).toContain("page.locator('.retro-modal-overlay').first()")
    expect(fn).toContain("page.locator('.lootbox-result-overlay').first()")
    expect(fn).toContain("state: 'detached'")
  })

  it('syncAutoMode dismisses open modals before clicking Settings', () => {
    const fn = requireAsyncFunction('syncAutoMode')
    const dismissIdx = fn.indexOf('dismissModals(page)')
    const settingsClickIdx = fn.indexOf('settingsBtn.click(')
    expect(dismissIdx).toBeGreaterThan(-1)
    expect(settingsClickIdx).toBeGreaterThan(dismissIdx)
  })

  it('handleDailyLootbox waits for inventory-overlay detach and does not silently swallow close errors', () => {
    const fn = requireAsyncFunction('handleDailyLootbox')
    expect(fn).toContain("waitForSelector('.inventory-overlay'")
    expect(fn).toContain("state: 'detached'")
    expect(fn).not.toMatch(/closeInventory\.click\(\)\.catch\(\(\) => \{\}\)/)
  })

  it('guards the .inventory-overlay locator handler with suppressInventoryHandler + noWaitAfter (deadlock v2 #645)', () => {
    // The #637 handler dismisses the inventory on EVERY intercepted action. During
    // handleDailyLootbox the overlay must stay OPEN (the lootbox button lives inside
    // it), so the handler fights the flow → infinite retry → 30s timeout (#645).
    // A bare `return` guard is NOT enough: Playwright waits for the selector to be
    // hidden after the handler unless noWaitAfter is set, which would still block.
    expect(qaBotSource).toContain('let suppressInventoryHandler = false')
    const addHandlerIdx = qaBotSource.indexOf('page.addLocatorHandler(')
    expect(addHandlerIdx).toBeGreaterThan(-1)
    const overlayLocatorIdx = qaBotSource.indexOf("page.locator('.inventory-overlay')", addHandlerIdx)
    expect(overlayLocatorIdx).toBeGreaterThan(-1)
    const handlerBlock = qaBotSource.slice(overlayLocatorIdx, overlayLocatorIdx + 700)
    expect(handlerBlock).toContain('if (suppressInventoryHandler) return')
    expect(handlerBlock).toContain('noWaitAfter: true')
  })

  it('registers a locator handler for .offline-gains-overlay guarded by suppressOfflineGainsHandler (#2039)', () => {
    expect(qaBotSource).toContain('let suppressOfflineGainsHandler = false')
    const overlayLocatorIdx = qaBotSource.indexOf("page.locator('.offline-gains-overlay')")
    expect(overlayLocatorIdx).toBeGreaterThan(-1)
    const handlerBlock = qaBotSource.slice(overlayLocatorIdx, overlayLocatorIdx + 700)
    expect(handlerBlock).toContain('if (suppressOfflineGainsHandler) return')
    expect(handlerBlock).toContain('force: true')
    expect(handlerBlock).toContain("state: 'hidden'")
    expect(handlerBlock).toContain('noWaitAfter: true')
  })

  it('checkOfflineGains suppresses the offline-gains handler while capturing and re-arms it in finally (#2039)', () => {
    const fn = requireAsyncFunction('checkOfflineGains')
    expect(fn).toContain('suppressOfflineGainsHandler = true')
    expect(fn).toContain('suppressOfflineGainsHandler = false')
  })

  it('handleDailyLootbox suppresses the inventory handler before opening inventory and re-arms it on every exit path (#645)', () => {
    const fn = requireAsyncFunction('handleDailyLootbox')
    const setIdx = fn.indexOf('suppressInventoryHandler = true')
    const clickIdx = fn.indexOf('inventoryBtn.click()')
    expect(setIdx).toBeGreaterThan(-1)
    expect(setIdx).toBeLessThan(clickIdx)
    const afterSet = fn.slice(setIdx)
    const returnsAfter = (afterSet.match(/return \{/g) || []).length
    const unsets = (afterSet.match(/suppressInventoryHandler = false/g) || []).length
    expect(returnsAfter).toBeGreaterThan(0)
    expect(unsets).toBe(returnsAfter)
  })

  it('handleDailyLootbox dismisses a leftover inventory overlay before suppressing the handler and clicking Inventory (#1276)', () => {
    const fn = requireAsyncFunction('handleDailyLootbox')
    const overlayCheckIdx = fn.indexOf(".inventory-overlay")
    const setIdx = fn.indexOf('suppressInventoryHandler = true')
    const clickIdx = fn.indexOf('inventoryBtn.click()')
    expect(overlayCheckIdx).toBeGreaterThan(-1)
    expect(setIdx).toBeGreaterThan(-1)
    expect(clickIdx).toBeGreaterThan(-1)
    expect(overlayCheckIdx).toBeLessThan(setIdx)

    const guarded = fn.slice(overlayCheckIdx, setIdx)
    expect(guarded).toContain('isVisible')
    expect(guarded).toContain('alreadyOpen')
    expect(guarded).toContain('dismissModals(page)')
    expect(guarded).toContain("state: 'detached'")

    const beforeClick = fn.slice(overlayCheckIdx, clickIdx)
    expect(beforeClick).toContain("state: 'detached'")
  })

  it('syncAutoMode targets the Auto mode switch with a strict locator, never the generic [role="switch"] fallback (#653)', () => {
    // The composite locator '[role="switch"][aria-label="Auto mode"], [role="switch"],
    // .pixel-switch' .first() resolved to the PvE switch (ActionPanel, higher in DOM)
    // instead of the Auto mode switch inside the settings modal → click intercepted by
    // the settings-overlay → 30s timeout on every run (#653).
    const fn = requireAsyncFunction('syncAutoMode')
    expect(fn).toContain("getByRole('switch', { name: 'Auto mode' })")
    expect(fn).not.toContain('[role="switch"][aria-label="Auto mode"], [role="switch"], .pixel-switch')
    expect(fn).not.toMatch(/,\s*\[role="switch"\]/)
  })

  it('syncAutoMode verifies the settings overlay is open before clicking the Auto mode switch (#653)', () => {
    const fn = requireAsyncFunction('syncAutoMode')
    const overlayCheckIdx = fn.indexOf('settings-overlay')
    const clickIdx = fn.indexOf('autoSwitch.click()')
    expect(overlayCheckIdx).toBeGreaterThan(-1)
    expect(clickIdx).toBeGreaterThan(overlayCheckIdx)
  })

  it('syncAutoMode retries the toggle with force click when aria-checked does not change after click (#653)', () => {
    const fn = requireAsyncFunction('syncAutoMode')
    const firstClick = fn.indexOf('autoSwitch.click()')
    const forceClick = fn.indexOf('autoSwitch.click({ force: true })')
    expect(firstClick).toBeGreaterThan(-1)
    expect(forceClick).toBeGreaterThan(firstClick)
    const retryChecked = fn.indexOf("getAttribute('aria-checked')", forceClick)
    expect(retryChecked).toBeGreaterThan(forceClick)
  })
})

describe('QA Bot Locked Tab Skip Contract', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  function requireAsyncFunction(name: string): string {
    const fn = extractAsyncFunction(qaBotSource, name)
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
    return fn
  }

  it('defines an isTabLocked helper that detects disabled tabs or "Unlocks at LVL" titles (#685)', () => {
    const fn = extractAsyncFunction(qaBotSource, 'isTabLocked')
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error('qa-bot.mjs missing async function isTabLocked()')
    expect(fn).toContain('isDisabled()')
    expect(fn).toContain('Unlocks at LVL')
    expect(fn).toContain("getAttribute('title')")
  })

  it('testForgeSystem guards the Fusion tab click with isTabLocked and skips via createSkippedForgeResult (#685)', () => {
    const fn = requireAsyncFunction('testForgeSystem')
    const lockIdx = fn.indexOf('isTabLocked(fusionTab)')
    const clickIdx = fn.indexOf('fusionTab.click()')
    expect(lockIdx).toBeGreaterThan(-1)
    expect(clickIdx).toBeGreaterThan(lockIdx)
    const skipIdx = fn.indexOf('createSkippedForgeResult(', lockIdx)
    expect(skipIdx).toBeGreaterThan(-1)
    expect(skipIdx).toBeLessThan(clickIdx)
  })

  it('testForgeSystem guards the Upgrade tab click with isTabLocked and skips via createSkippedForgeResult (#685)', () => {
    const fn = requireAsyncFunction('testForgeSystem')
    const lockIdx = fn.indexOf('isTabLocked(upgradeTab)')
    const clickIdx = fn.indexOf('upgradeTab.click()')
    expect(lockIdx).toBeGreaterThan(-1)
    expect(clickIdx).toBeGreaterThan(lockIdx)
    const skipIdx = fn.indexOf('createSkippedForgeResult(', lockIdx)
    expect(skipIdx).toBeGreaterThan(-1)
    expect(skipIdx).toBeLessThan(clickIdx)
  })

  it('testShopSystem guards the Shop tab click with isTabLocked and returns createSkippedShopResult (#685)', () => {
    const fn = requireAsyncFunction('testShopSystem')
    const lockIdx = fn.indexOf('isTabLocked(shopTab)')
    const clickIdx = fn.indexOf('shopTab.click()')
    expect(lockIdx).toBeGreaterThan(-1)
    expect(clickIdx).toBeGreaterThan(lockIdx)
    const skipIdx = fn.indexOf('createSkippedShopResult(', lockIdx)
    expect(skipIdx).toBeGreaterThan(-1)
    expect(skipIdx).toBeLessThan(clickIdx)
  })

  it('testShopSystem opens the inventory modal instead of navigating to the Forge page (#724)', () => {
    // The shop moved from a Forge tab to a tab inside the Inventory modal
    // (InventoryPanel.tsx tabs 🎒 INVENTORY / 🏪 SHOP). The bot must open the
    // inventory via the arena header button and find the SHOP tab there, not
    // navigate to /forge and look for a non-existent Shop tab.
    const fn = requireAsyncFunction('testShopSystem')
    expect(fn).not.toContain('navigateToForge(page)')
    expect(fn).toContain("button[aria-label=\"Inventory\"]")
    expect(fn).toContain('.inventory-overlay')
    expect(fn).toContain('button[role="tab"]:has-text("SHOP")')
    expect(fn).not.toContain('.forge-tab:has-text("Shop")')
  })

  it('testShopSystem suppresses the inventory overlay handler before opening the modal and re-arms it on every exit path (#724)', () => {
    // The .inventory-overlay locator handler dismisses the overlay on EVERY
    // Playwright action while it is visible (#637/#645/#710). Opening the
    // inventory to reach the shop would deadlock unless the handler is
    // suppressed for the whole read and re-armed on every exit path.
    const fn = requireAsyncFunction('testShopSystem')
    const setIdx = fn.indexOf('suppressInventoryHandler = true')
    const invBtnClickIdx = fn.indexOf('invBtn.click()')
    expect(setIdx).toBeGreaterThan(-1)
    expect(setIdx).toBeLessThan(invBtnClickIdx)
    const afterSet = fn.slice(setIdx)
    const returnsAfter = (afterSet.match(/\breturn (?:shopResult|createSkippedShopResult)/g) || []).length
    const unsets = (afterSet.match(/suppressInventoryHandler = false/g) || []).length
    expect(returnsAfter).toBeGreaterThan(0)
    expect(unsets).toBe(returnsAfter)
  })

  it('testShopSystem closes the inventory modal (not leaveForge) after the shop read (#724)', () => {
    const fn = requireAsyncFunction('testShopSystem')
    expect(fn).not.toContain('leaveForge(page)')
    expect(fn).toContain('button[aria-label="Close inventory"], .inventory-close')
  })
})

describe('QA Bot Fight CTA Robustness Contract', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  function requireAsyncFunction(name: string): string {
    const fn = extractAsyncFunction(qaBotSource, name)
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
    return fn
  }

  it('togglePveMode clicks the bottom PVE/PVP tab and verifies its selected state (#689, #1387)', () => {
    // Since the mobile tab bar, the mode is encoded by aria-selected on the
    // tab (not aria-checked on a switch). The bot must read the real state
    // before clicking, never assume the desired boolean, and retry with a
    // force click when the first tap does not register.
    const fn = requireAsyncFunction('togglePveMode')
    expect(fn).toContain('arena-bottom-tabs')
    expect(fn).toContain("getAttribute('aria-selected')")
    expect(fn).toContain('readSelected')
    expect(fn).toContain('force: true')
    expect(fn).toContain('button.click({ timeout: 5000 })')
    expect(fn).not.toContain('isOn !== enablePve')
  })

  it('readArenaStatus exposes fightButtonEnabled, isSearching and isPveLocked (#689)', () => {
    const fn = requireAsyncFunction('readArenaStatus')
    expect(fn).toContain('fightButtonEnabled')
    expect(fn).toContain('isDisabled()')
    expect(fn).toContain('isSearching')
    expect(fn).toContain('isPveLocked')
    expect(fn).toContain("fightButtonLabel.includes('SEARCHING')")
    expect(fn).toContain("fightButtonLabel.includes('LOCKED LVL')")
  })

  it('defines a buildArenaStatusRecord helper capturing the fight-gate diagnostics (#689)', () => {
    const fn = extractAsyncFunction(qaBotSource, 'buildArenaStatusRecord')
      ?? (() => {
        const start = qaBotSource.indexOf('function buildArenaStatusRecord(')
        if (start === -1) return null
        const bodyStart = qaBotSource.indexOf('{', start)
        let depth = 0
        for (let i = bodyStart; i < qaBotSource.length; i++) {
          if (qaBotSource[i] === '{') depth++
          else if (qaBotSource[i] === '}') {
            depth--
            if (depth === 0) return qaBotSource.slice(start, i + 1)
          }
        }
        return null
      })()
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error('qa-bot.mjs missing function buildArenaStatusRecord()')
    for (const key of ['fightButtonLabel', 'fightButtonVisible', 'fightButtonEnabled', 'fightsAvailable', 'isResting', 'hasFightCta', 'isSearching', 'isPveLocked']) {
      expect(fn).toContain(key)
    }
  })

  it('runFightSequence gates fights on fightButtonEnabled + energy, not the raw FIGHT label (#689)', () => {
    const fn = requireAsyncFunction('runFightSequence')
    expect(fn).toContain('!arenaStatus.fightButtonEnabled')
    expect(fn).not.toContain('!arenaStatus.hasFightCta')
    expect(fn).toContain('runRecord.arena_status = buildArenaStatusRecord(')
  })

  it('runFightSequence treats SEARCHING... with a wait+retry loop (max 2 retries) before failing (#689)', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const searchIdx = fn.indexOf('isSearching')
    expect(searchIdx).toBeGreaterThan(-1)
    expect(fn.indexOf('await sleep(3000)', searchIdx)).toBeGreaterThan(searchIdx)
    expect(fn.indexOf('retry < 2', searchIdx)).toBeGreaterThan(searchIdx)
  })

  it('runFightSequence falls back from PvE-locked (LOCKED LVL) to PvP mode before replacing the character (#689)', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const lockIdx = fn.indexOf('isPveLocked')
    expect(lockIdx).toBeGreaterThan(-1)
    const toggleIdx = fn.indexOf('togglePveMode(page, false)', lockIdx)
    expect(toggleIdx).toBeGreaterThan(lockIdx)
    const missingCtaIdx = fn.indexOf("'missing-fight-cta'")
    expect(missingCtaIdx).toBeGreaterThan(toggleIdx)
  })

  it('defines a retryArenaReload helper that reloads the page and re-waits for the arena (#689)', () => {
    const fn = extractAsyncFunction(qaBotSource, 'retryArenaReload')
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error('qa-bot.mjs missing async function retryArenaReload()')
    expect(fn).toContain('page.reload(')
    expect(fn).toContain('waitForArena(page')
  })

  it('runFightSequence reloads the arena before replacing the character on missing-fight-cta (#689)', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const reloadIdx = fn.indexOf('retryArenaReload(page)')
    expect(reloadIdx).toBeGreaterThan(-1)
    const missingIdx = fn.indexOf("'missing-fight-cta'")
    expect(missingIdx).toBeGreaterThan(reloadIdx)
  })

  it('runRecord initializes arena_status to null (#689)', () => {
    expect(qaBotSource).toContain('arena_status: null')
  })

  it('readArenaStatus parses bossLockedLevel from the LOCKED LVL label (#705)', () => {
    const fn = requireAsyncFunction('readArenaStatus')
    expect(fn).toContain('bossLockedLevel')
    expect(fn).toContain('match(/LOCKED LVL')
  })

  it('runFightSequence records a PvE-observation (pve_data.pve_shifted) when the boss is locked (Option A, #705)', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const lockIdx = fn.indexOf('isPveLocked')
    expect(lockIdx).toBeGreaterThan(-1)
    expect(fn.indexOf('pve_data.pve_shifted = true', lockIdx)).toBeGreaterThan(lockIdx)
    expect(fn.indexOf('captureBossStatus(page)', lockIdx)).toBeGreaterThan(lockIdx)
    expect(fn.indexOf('togglePveMode(page, false)', lockIdx)).toBeGreaterThan(lockIdx)
  })

  it('runFightSequence launches a real boss fight via captureBossFight once the character reaches the boss gate (Option B, #705)', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const lockIdx = fn.indexOf('isPveLocked')
    expect(lockIdx).toBeGreaterThan(-1)
    expect(fn.indexOf('currentLevel >= bossLockedLevel', lockIdx)).toBeGreaterThan(lockIdx)
    expect(fn.indexOf('captureBossFight(page, runKey', lockIdx)).toBeGreaterThan(lockIdx)
  })

  it('defines a captureBossStatus helper reading boss name/HP from the arena DOM (#705)', () => {
    const fn = requireAsyncFunction('captureBossStatus')
    expect(fn).toContain('.boss-hp-name')
    expect(fn).toContain('.boss-hp-num')
    expect(fn).toContain('boss_name')
    expect(fn).toContain('boss_max_hp')
  })

  it('defines a captureBossFight helper producing a fight_type: boss record (#705)', () => {
    const fn = requireAsyncFunction('captureBossFight')
    expect(fn).toContain("fight_type: 'boss'")
    expect(fn).toContain("bossStatus.boss_name || BOSS_NAME")
    expect(fn).toContain('VICTORY')
  })

  it('runRecord pve_data initializes pve_shifted to false (#705)', () => {
    expect(qaBotSource).toContain('pve_shifted: false')
  })
})

describe('QA Character Replacement Exclusion', () => {
  describe('isCharacterReplacedRun', () => {
    it('detects replacement when final_max_hp < initial_max_hp - 10 (#696)', () => {
      const r: RunRecord = {
        date: '2026-08-13', run: '339', character: 'SWIFTVALE', fights: [], errors: [],
        initial_max_hp: 442, final_max_hp: 213,
      }
      expect(isCharacterReplacedRun(r)).toBe(true)
    })

    it('keeps runs with healthy HP growth (no drop > 10)', () => {
      const r: RunRecord = {
        date: '2026-08-13', run: '341', character: 'RIDERSAGE', fights: [], errors: [],
        initial_max_hp: 224, final_max_hp: 277,
      }
      expect(isCharacterReplacedRun(r)).toBe(false)
    })

    it('detects replacement via character_action created-after-* even without HP data', () => {
      const r: RunRecord = {
        date: '2026-08-13', run: 'r1', character: 'X', fights: [], errors: [],
        character_action: 'created-after-exhausted-energy', replaced_character: 'Y',
      }
      expect(isCharacterReplacedRun(r)).toBe(true)
    })

    it('keeps runs with created-after-* action but no replaced_character', () => {
      const r: RunRecord = {
        date: '2026-08-13', run: 'r2', character: 'X', fights: [], errors: [],
        character_action: 'created-after-exhausted-energy',
      }
      expect(isCharacterReplacedRun(r)).toBe(false)
    })

    it('keeps runs with replaced_character but a non-created-after action', () => {
      const r: RunRecord = {
        date: '2026-08-13', run: 'r3', character: 'X', fights: [], errors: [],
        character_action: 'reused', replaced_character: 'Y',
      }
      expect(isCharacterReplacedRun(r)).toBe(false)
    })
  })

  describe('computeHpAnalysis', () => {
    it('excludes replaced-character runs from the averages and reports the exclusion count (#696)', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-13', run: '339', character: 'SWIFTVALE', fights: [], errors: [],
          initial_max_hp: 442, final_max_hp: 213,
          character_action: 'created-after-exhausted-energy', replaced_character: 'BLACKAGENT',
        },
        {
          date: '2026-08-13', run: '340', character: 'RIDERSAGE', fights: [], errors: [],
          initial_max_hp: 320, final_max_hp: 224,
          character_action: 'created-after-exhausted-energy', replaced_character: 'SWIFTVALE',
        },
        {
          date: '2026-08-13', run: '341', character: 'RIDERSAGE', fights: [], errors: [],
          initial_max_hp: 224, final_max_hp: 277, character_action: 'reused',
        },
      ]
      const result = computeHpAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.runs_with_hp_data).toBe(1)
      expect(result!.runs_excluded_by_character_replacement).toBe(2)
      expect(result!.avg_initial_max_hp).toBe(224)
      expect(result!.avg_final_max_hp).toBe(277)
      expect(result!.avg_hp_growth_per_run).toBe(53)
    })

    it('keeps all runs when no replacement is detected', () => {
      const runs: RunRecord[] = [
        { date: '2026-08-13', run: 'r1', character: 'A', fights: [], errors: [], initial_max_hp: 200, final_max_hp: 220 },
        { date: '2026-08-13', run: 'r2', character: 'B', fights: [], errors: [], initial_max_hp: 300, final_max_hp: 310 },
      ]
      const result = computeHpAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.runs_with_hp_data).toBe(2)
      expect(result!.runs_excluded_by_character_replacement).toBe(0)
      expect(result!.avg_hp_growth_per_run).toBe(15) // (20 + 10) / 2
    })
  })

  describe('analyze-qa-stats.ts source contract', () => {
    it('applies the character-replacement filter to HP/essence analysis and reports excluded runs (#696)', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('runs_excluded_by_character_replacement')
      expect(source).toContain('r.final_max_hp < r.initial_max_hp - 10')
      expect(source).toContain("startsWith('created-after-')")
      expect(source).toContain('allRunsWithEssenceData.filter(r => !isCharacterReplacedRun(r))')
    })
  })
})

describe('QA PvE→Boss Shift Analyzer Contract (#705)', () => {
  it('analyze-qa-stats.ts exposes the pve_shifted flag and boss fight metrics', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain("f.fight_type === 'boss'")
    expect(source).toContain('pve_shifted')
    expect(source).toContain('boss_fights')
    expect(source).toContain('boss_win_rate')
    expect(source).toContain('VOID TITAN')
    expect(source).toContain('isBossFight')
  })
})

describe('QA Shop Simulated Affordability Analysis (#711)', () => {
  describe('computeShopSimulatedAnalysis', () => {
    it('returns null when no run has shop_data with offers', () => {
      const runs: RunRecord[] = [
        { date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [], shop_data: { offers: [] } },
        { date: '2026-08-16', run: 'r2', character: 'B', fights: [], errors: [] },
      ]
      expect(computeShopSimulatedAnalysis(runs)).toBeNull()
    })

    it('counts affordable offers per run (price <= essence_before)', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          shop: { essence_before: 200 },
          shop_data: {
            offers: [
              { name: 'Marchandise', rarity: 'common', price: 150 },
              { name: 'Pièce rare', rarity: 'rare', price: 250 },
              { name: 'Coffre mystère', rarity: 'epic', price: 350 },
            ],
          },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.runs_with_shop_data).toBe(1)
      expect(result!.affordable_offer_count).toBe(1)
      expect(result!.avg_affordable_offer_count).toBe(1)
      expect(result!.would_purchase_runs).toBe(1)
      expect(result!.simulated_purchase_rate).toBe(1)
    })

    it('marks a run as would_purchase when essence_before >= cheapest offer price', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          shop: { essence_before: 150 },
          shop_data: {
            offers: [
              { name: 'Marchandise', rarity: 'common', price: 150 },
              { name: 'Pièce rare', rarity: 'rare', price: 250 },
            ],
          },
        },
        {
          date: '2026-08-16', run: 'r2', character: 'B', fights: [], errors: [],
          shop: { essence_before: 40 },
          shop_data: {
            offers: [
              { name: 'Marchandise', rarity: 'common', price: 150 },
              { name: 'Pièce rare', rarity: 'rare', price: 250 },
            ],
          },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.would_purchase_runs).toBe(1)
      expect(result!.simulated_purchase_rate).toBe(0.5)
      expect(result!.affordable_offer_count).toBe(1)
    })

    it('computes the simulated_purchase_rate across all runs with shop_data', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          shop: { essence_before: 500 },
          shop_data: { offers: [{ name: 'Item', rarity: 'rare', price: 200 }] },
        },
        {
          date: '2026-08-16', run: 'r2', character: 'B', fights: [], errors: [],
          shop: { essence_before: 100 },
          shop_data: { offers: [{ name: 'Item', rarity: 'rare', price: 200 }] },
        },
        {
          date: '2026-08-16', run: 'r3', character: 'C', fights: [], errors: [],
          shop: { essence_before: 220 },
          shop_data: { offers: [{ name: 'Item', rarity: 'rare', price: 200 }] },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.would_purchase_runs).toBe(2)
      expect(result!.simulated_purchase_rate).toBe(0.667) // Math.round(2/3 * 1000) / 1000
      expect(result!.avg_essence_before).toBe(273.33)
    })

    it('aggregates the offer pool: avg/min/max price and rarity distribution', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          shop: { essence_before: 300 },
          shop_data: {
            offers: [
              { name: 'Marchandise', rarity: 'common', price: 150 },
              { name: 'Pièce rare', rarity: 'RARE', price: 250 },
              { name: 'Coffre mystère', rarity: 'epic', price: 350 },
            ],
          },
        },
        {
          date: '2026-08-16', run: 'r2', character: 'B', fights: [], errors: [],
          shop: { essence_before: 400 },
          shop_data: {
            offers: [
              { name: 'Marchandise', rarity: 'common', price: 150 },
              { name: 'Pièce rare', rarity: 'rare', price: 250 },
            ],
          },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.avg_offer_price).toBe(230) // (150+250+350+150+250) / 5
      expect(result!.min_offer_price).toBe(150)
      expect(result!.max_offer_price).toBe(350)
      expect(result!.offer_rarity_distribution).toEqual({ common: 2, rare: 2, epic: 1 })
    })

    it('falls back to essence.shop_before when shop.essence_before is missing', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          essence: { shop_before: 180 },
          shop_data: { offers: [{ name: 'Item', rarity: 'common', price: 150 }] },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.avg_essence_before).toBe(180)
      expect(result!.would_purchase_runs).toBe(1)
    })

    it('ignores offers with null price but keeps runs with valid prices', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          shop: { essence_before: 200 },
          shop_data: {
            offers: [
              { name: 'Unparsed', rarity: null, price: null },
              { name: 'Marchandise', rarity: 'common', price: 150 },
            ],
          },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.avg_offer_price).toBe(150)
      expect(result!.affordable_offer_count).toBe(1)
      expect(result!.would_purchase_runs).toBe(1)
    })

    it('keeps runs without essence_before in the denominator but not in would_purchase', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          shop: { essence_before: null },
          shop_data: { offers: [{ name: 'Item', rarity: 'common', price: 150 }] },
        },
        {
          date: '2026-08-16', run: 'r2', character: 'B', fights: [], errors: [],
          shop: { essence_before: 200 },
          shop_data: { offers: [{ name: 'Item', rarity: 'common', price: 150 }] },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.runs_with_shop_data).toBe(2)
      expect(result!.would_purchase_runs).toBe(1)
      expect(result!.simulated_purchase_rate).toBe(0.5)
      expect(result!.avg_essence_before).toBe(200)
      expect(result!.avg_affordable_offer_count).toBe(1)
    })

    it('handles no offer prices at all (all null)', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-16', run: 'r1', character: 'A', fights: [], errors: [],
          shop: { essence_before: 200 },
          shop_data: { offers: [{ name: 'X', rarity: null, price: null }] },
        },
      ]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.avg_offer_price).toBeNull()
      expect(result!.min_offer_price).toBeNull()
      expect(result!.max_offer_price).toBeNull()
      expect(result!.affordable_offer_count).toBe(0)
      expect(result!.would_purchase_runs).toBe(0)
      expect(result!.simulated_purchase_rate).toBe(0)
    })
  })

  describe('analyze-qa-stats.ts source contract (#711)', () => {
    it('exposes shop.simulated with affordability metrics and a purchase-rate suggestion', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('shop_data?.offers')
      expect(source).toContain('affordable_offer_count')
      expect(source).toContain('would_purchase_runs')
      expect(source).toContain('simulated_purchase_rate')
      expect(source).toContain('offer_rarity_distribution')
      expect(source).toContain('simulated: shopSimulated')
      expect(source).toContain('r.shop?.essence_before ?? r.essence?.shop_before')
    })
  })
})

describe('QA Shop Real Purchase Analysis (#1229)', () => {
  let shopRunSeq = 0

  function shopRun(
    purchased: boolean,
    cost: number | null,
    rarity: string | null,
    offerIndex: number | null,
    cohort: { name: string; essence_budget: number | null } | null = null,
    essenceBefore = 435,
  ): RunRecord {
    shopRunSeq++
    return {
      date: '2026-10-18', run: `s-${shopRunSeq}`, character: 'QA-PERSI', fights: [], errors: [],
      shop: { essence_before: essenceBefore, purchased, cost, item_rarity: rarity },
      shop_data: {
        offers: [
          { name: 'Marchandise', rarity: 'common', price: 24 },
          { name: 'Pièce rare', rarity: 'rare', price: 48 },
          { name: 'Coffre mystère', rarity: null, price: 41 },
        ],
        purchased_offer: offerIndex,
      },
      cohort,
    }
  }

  describe('computeShopRealAnalysis', () => {
    it('returns null when no run has shop_data with offers', () => {
      const runs: RunRecord[] = [
        { date: '2026-10-18', run: 'r1', character: 'A', fights: [], errors: [], shop_data: { offers: [] } },
        { date: '2026-10-18', run: 'r2', character: 'B', fights: [], errors: [] },
      ]
      expect(computeShopRealAnalysis(runs)).toBeNull()
    })

    it('computes real_purchase_rate from shop.purchased over runs with offers', () => {
      const runs: RunRecord[] = Array.from({ length: 12 }, (_, i) => shopRun(i < 9, i < 9 ? 24 : null, i < 9 ? 'UNCOMMON' : null, i < 9 ? 0 : null))
      const result = computeShopRealAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.runs_with_shop_data).toBe(12)
      expect(result!.runs_with_purchase).toBe(9)
      expect(result!.real_purchase_rate).toBe(0.75)
    })

    it('aggregates avg purchase cost, rarity distribution and cheapest-offer share', () => {
      const runs: RunRecord[] = [
        shopRun(true, 24, 'UNCOMMON', 0),
        shopRun(true, 30, 'RARE', 0),
        shopRun(true, 60, 'EPIC', 1),
        shopRun(false, null, null, null),
      ]
      const result = computeShopRealAnalysis(runs)
      expect(result).not.toBeNull()
      expect(result!.runs_with_purchase).toBe(3)
      expect(result!.real_purchase_rate).toBe(0.75)
      expect(result!.avg_purchase_cost).toBe(38)
      expect(result!.purchase_rarity_distribution).toEqual({ uncommon: 1, rare: 1, epic: 1 })
      expect(result!.cheapest_offer_share).toBe(0.667)
    })

    it('reports cheapest_offer_share 1 when every purchase targets offer index 0', () => {
      const runs: RunRecord[] = Array.from({ length: 12 }, () => shopRun(true, 24, 'UNCOMMON', 0))
      const result = computeShopRealAnalysis(runs)
      expect(result!.real_purchase_rate).toBe(1)
      expect(result!.cheapest_offer_share).toBe(1)
    })

    it('leaves cheapest_offer_share null when no purchased_offer index was captured', () => {
      const runs: RunRecord[] = Array.from({ length: 12 }, () => shopRun(true, 24, 'UNCOMMON', null))
      const result = computeShopRealAnalysis(runs)
      expect(result!.cheapest_offer_share).toBeNull()
    })
  })

  describe('shopRealSuggestions', () => {
    const MID_COHORT = { name: 'QA-MID', essence_budget: 150 }

    it('drives the price suggestion from the real rate once >= 10 segmented runs with offers', () => {
      const runs: RunRecord[] = Array.from({ length: 12 }, (_, i) =>
        shopRun(true, 24, 'UNCOMMON', i % 2, MID_COHORT))
      const suggestions = shopRealSuggestions(computeShopRealAnalysis(runs))
      expect(suggestions.some(s => s.includes('Real shop purchase rate') && s.includes('raising SHOP_OFFERS prices'))).toBe(true)
      expect(suggestions.some(s => s.includes('cheapest offer'))).toBe(false)
    })

    it('suggests lowering prices on a near-zero real purchase rate', () => {
      const runs: RunRecord[] = Array.from({ length: 12 }, (_, i) => shopRun(i === 0, i === 0 ? 24 : null, i === 0 ? 'UNCOMMON' : null, i === 0 ? 0 : null))
      const suggestions = shopRealSuggestions(computeShopRealAnalysis(runs))
      expect(suggestions.some(s => s.includes('lowering SHOP_OFFERS prices'))).toBe(true)
    })

    it('stays silent below REAL_SHOP_MIN_RUNS so the caller can fall back to the simulation', () => {
      const runs: RunRecord[] = Array.from({ length: 9 }, () => shopRun(true, 24, 'UNCOMMON', 0))
      expect(shopRealSuggestions(computeShopRealAnalysis(runs))).toEqual([])
    })

    it('ne recommande pas de hausse quand tous les achats visent l\'offre la moins chère', () => {
      const runs: RunRecord[] = Array.from({ length: 12 }, () => shopRun(true, 24, 'UNCOMMON', 0, MID_COHORT))
      const suggestions = shopRealSuggestions(computeShopRealAnalysis(runs))
      expect(suggestions.some(s => s.includes('raising SHOP_OFFERS prices'))).toBe(false)
      expect(suggestions.some(s => s.includes('hoarding / offer-structure'))).toBe(true)
    })

    it('fixture #1277 : taux 0,72 + cheapest 1.0 + 58 unsegmented → aucune suggestion de hausse', () => {
      const fresh = { name: 'QA-FRESH', essence_budget: 50 }
      const mid = { name: 'QA-MID', essence_budget: 150 }
      const runs: RunRecord[] = [
        ...Array.from({ length: 58 }, (_, i) =>
          shopRun(i < 44, i < 44 ? 21 : null, i < 44 ? 'UNCOMMON' : null, i < 44 ? 0 : null)),
        shopRun(false, null, null, null, fresh),
        shopRun(false, null, null, null, fresh),
        shopRun(false, null, null, null, mid),
      ]
      const analysis = computeShopRealAnalysis(runs)
      expect(analysis?.runs_with_shop_data).toBe(61)
      expect(analysis?.runs_with_purchase).toBe(44)
      expect(analysis?.real_purchase_rate).toBe(0.721)
      expect(analysis?.cheapest_offer_share).toBe(1)

      const suggestions = shopRealSuggestions(analysis)
      expect(suggestions.some(s => s.includes('raising SHOP_OFFERS prices'))).toBe(false)
      expect(suggestions.some(s => s.includes('measurement pending'))).toBe(true)
    })

    it('fixture #1277 : taux 0,72 + cheapest 0.5 + 10 runs segmentés → la hausse reste possible', () => {
      const runs: RunRecord[] = Array.from({ length: 25 }, (_, i) =>
        shopRun(i < 18, i < 18 ? 21 : null, i < 18 ? 'UNCOMMON' : null, i < 18 ? i % 2 : null, MID_COHORT))
      const analysis = computeShopRealAnalysis(runs)
      expect(analysis?.real_purchase_rate).toBe(0.72)
      expect(analysis?.cheapest_offer_share).toBe(0.5)

      const suggestions = shopRealSuggestions(analysis)
      expect(suggestions.some(s => s.includes('raising SHOP_OFFERS prices'))).toBe(true)
      expect(suggestions.some(s => s.includes('measurement pending'))).toBe(false)
    })

    it('fixture #1368 : unsegmented ne gonfle plus le constat et ne contredit pas le funnel FRESH', () => {
      const fresh = { name: 'QA-FRESH', essence_budget: 50 }
      const mid = { name: 'QA-MID', essence_budget: 40 }
      const end = { name: 'QA-END', essence_budget: 60 }
      const runs: RunRecord[] = [
        ...Array.from({ length: 9 }, () => shopRun(false, null, null, null, fresh, 9.56)),
        ...Array.from({ length: 20 }, () => shopRun(true, 26, 'UNCOMMON', 0, mid, 37.95)),
        ...Array.from({ length: 30 }, () => shopRun(true, 26, 'UNCOMMON', 0, end, 40.42)),
        ...Array.from({ length: 40 }, () => shopRun(true, 26, 'UNCOMMON', 0, null, 319.59)),
      ]
      const suggestions = shopRealSuggestions(computeShopRealAnalysis(runs))
      expect(suggestions.some(s => s.includes('~6') || s.includes('6×'))).toBe(false)
      expect(suggestions.some(s => s.includes('hoarding / offer-structure'))).toBe(false)
      expect(suggestions.some(s => s.includes('QA-FRESH funnel'))).toBe(true)
      expect(suggestions.filter(s => s.includes('shop'))).toHaveLength(1)
    })

    it('fixture #1368 : le ratio du constat se calcule sur les cohortes segmentées', () => {
      const mid = { name: 'QA-MID', essence_budget: 40 }
      const end = { name: 'QA-END', essence_budget: 60 }
      const runs: RunRecord[] = [
        ...Array.from({ length: 20 }, () => shopRun(true, 26, 'UNCOMMON', 0, mid, 37.95)),
        ...Array.from({ length: 30 }, () => shopRun(true, 26, 'UNCOMMON', 0, end, 40.42)),
        ...Array.from({ length: 40 }, () => shopRun(true, 26, 'UNCOMMON', 0, null, 319.59)),
      ]
      const suggestions = shopRealSuggestions(computeShopRealAnalysis(runs))
      const hoarding = suggestions.find(s => s.includes('hoarding / offer-structure'))
      expect(hoarding).toBeDefined()
      expect(hoarding).toContain('~1.5×')
      expect(hoarding).not.toContain('~6')
    })

    it('fixture #1368 : cheapest porté par unsegmented → measurement pending, pas de constat cheapest', () => {
      const mid = { name: 'QA-MID', essence_budget: 40 }
      const runs: RunRecord[] = [
        ...Array.from({ length: 100 }, (_, i) => shopRun(true, 26, 'UNCOMMON', i < 94 ? 0 : 1, mid, 40)),
        ...Array.from({ length: 90 }, () => shopRun(true, 26, 'UNCOMMON', 0, null, 319)),
      ]
      const analysis = computeShopRealAnalysis(runs)
      expect(analysis?.cheapest_offer_share).toBe(0.968)
      const suggestions = shopRealSuggestions(analysis)
      expect(suggestions.some(s => s.includes('hoarding / offer-structure'))).toBe(false)
      expect(suggestions.some(s => s.includes('target the cheapest offer'))).toBe(false)
      expect(suggestions.some(s => s.includes('measurement pending'))).toBe(true)
    })

    it('fixture #1370 : cheapestPending avec assez de runs segmentés ne prétend pas un déficit de runs', () => {
      const mid = { name: 'QA-MID', essence_budget: 40 }
      const runs: RunRecord[] = [
        ...Array.from({ length: 100 }, (_, i) => shopRun(true, 26, 'UNCOMMON', i < 94 ? 0 : 1, mid, 40)),
        ...Array.from({ length: 90 }, () => shopRun(true, 26, 'UNCOMMON', 0, null, 319)),
      ]
      const analysis = computeShopRealAnalysis(runs)
      expect(analysis?.runs_with_shop_data).toBe(190)
      const pending = shopRealSuggestions(analysis).find(s => s.includes('measurement pending'))
      expect(pending).toBeDefined()
      expect(pending).not.toContain('below REAL_SHOP_MIN_RUNS')
      expect(pending).toContain('not yet confirmed by segmented cohorts')
    })

    it('fixture #1370 : measurement pending par déficit de runs segmentés nomme le seuil', () => {
      const runs: RunRecord[] = [
        ...Array.from({ length: 58 }, () => shopRun(true, 24, 'UNCOMMON', 0)),
        shopRun(false, null, null, null, { name: 'QA-FRESH', essence_budget: 50 }),
        shopRun(false, null, null, null, { name: 'QA-MID', essence_budget: 40 }),
        shopRun(false, null, null, null, { name: 'QA-END', essence_budget: 60 }),
      ]
      const pending = shopRealSuggestions(computeShopRealAnalysis(runs)).find(s => s.includes('measurement pending'))
      expect(pending).toBeDefined()
      expect(pending).toContain(`below REAL_SHOP_MIN_RUNS=${REAL_SHOP_MIN_RUNS}`)
    })
  })

  describe('analyze-qa-stats.ts source contract (#1229)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    it('exposes the real purchase metrics alongside the simulated proxy', () => {
      expect(source).toContain('computeShopRealAnalysis')
      expect(source).toContain('runs_with_purchase')
      expect(source).toContain('real_purchase_rate')
      expect(source).toContain('avg_purchase_cost')
      expect(source).toContain('purchase_rarity_distribution')
      expect(source).toContain('cheapest_offer_share')
      expect(source).toContain('real: shopReal')
    })

    it('switches the price suggestion to the real rate above REAL_SHOP_MIN_RUNS and keeps the simulated fallback', () => {
      expect(source).toContain('REAL_SHOP_MIN_RUNS')
      expect(source).toContain('Real shop purchase rate')
      expect(source).toContain('Simulated shop purchase rate')
      expect(source).toContain('calibrate on cost relative to essence')
    })

    it('distingue les causes measurement pending et cheapest pending (#1370)', () => {
      expect(source).toContain('not yet confirmed by segmented cohorts')
      expect(source).toContain('below REAL_SHOP_MIN_RUNS=')
    })
  })

  describe('per-cohort/per-price verdicts (#1479)', () => {
    function cellRun(opts: {
      cohort: string
      budget: number
      price: number
      purchased: boolean
      essenceBefore?: number
      budgetLimited?: boolean
      blockedAt?: number | null
      run: string
    }): QARunRecord {
      return {
        date: '2026-10-20',
        run: opts.run,
        character: opts.cohort,
        character_type: 'persistent',
        cohort: { name: opts.cohort, essence_budget: opts.budget },
        initial_level: 5,
        final_stats: { level: 5, xp: 10, wins: 1, losses: 0 },
        fights: [{ result: 'victory', xp: 10, fight_duration_ms: 1000 }],
        errors: [],
        shop: {
          visited: true,
          essence_before: opts.essenceBefore ?? 100,
          purchased: opts.purchased,
          cost: opts.purchased ? opts.price : null,
          item_rarity: opts.purchased ? 'RARE' : null,
        },
        shop_data: {
          offers: [{ name: 'Offer', rarity: 'rare', price: opts.price }],
          purchased_offer: opts.purchased ? 0 : null,
          essence_budget: opts.budget,
          budget_limited: opts.budgetLimited ?? false,
          budget_blocked_price: opts.blockedAt ?? null,
        },
      } as unknown as QARunRecord
    }

    it('calcule les taux par cohorte/prix et expose n', () => {
      const runs: QARunRecord[] = []
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-FRESH', budget: 50, price: 30, purchased: i < 2, run: `f-${i}` }))
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-MID', budget: 58, price: 58, purchased: i < 8, run: `m-${i}` }))
      const report = analyze(runs)
      const fresh = report.shop.real?.cohorts.find(c => c.cohort === 'QA-FRESH')
      const mid = report.shop.real?.cohorts.find(c => c.cohort === 'QA-MID')
      const fresh30 = fresh?.price_points.find(p => p.price === 30)
      const mid58 = mid?.price_points.find(p => p.price === 58)
      expect(fresh30?.runs).toBe(10)
      expect(fresh30?.purchase_rate).toBe(0.2)
      expect(mid58?.runs).toBe(10)
      expect(mid58?.purchase_rate).toBe(0.8)
    })

    it('ne suggère pas de prix si n < 10 dans la cellule', () => {
      const runs: QARunRecord[] = []
      for (let i = 0; i < 9; i++) runs.push(cellRun({ cohort: 'QA-FRESH', budget: 50, price: 30, purchased: false, run: `f-${i}` }))
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-MID', budget: 90, price: 30, purchased: true, run: `m-${i}` }))
      const report = analyze(runs)
      expect(report.suggestions.some(s => s.includes('QA-FRESH @ 30💎'))).toBe(false)
      const fresh30 = report.shop.real?.cohorts.find(c => c.cohort === 'QA-FRESH')?.price_points.find(p => p.price === 30)
      expect(fresh30?.purchase_rate).toBeNull()
    })

    it('marque la divergence de cohorte sans accessibilité comme signal à investiguer', () => {
      const runs: QARunRecord[] = []
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-FRESH', budget: 90, price: 30, purchased: false, essenceBefore: 100, run: `f-${i}` }))
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-MID', budget: 90, price: 30, purchased: true, essenceBefore: 100, run: `m-${i}` }))
      const report = analyze(runs)
      expect(report.suggestions.some(s => s.includes('Shop cohort divergence') && s.includes('without accessibility explanation'))).toBe(true)
    })

    it('explique la divergence par accessibilité/robinet quand la cohorte est hors portée', () => {
      const runs: QARunRecord[] = []
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-FRESH', budget: 90, price: 88, purchased: false, essenceBefore: 20, run: `f-${i}` }))
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-MID', budget: 90, price: 88, purchased: true, essenceBefore: 100, run: `m-${i}` }))
      const report = analyze(runs)
      expect(report.suggestions.some(s => s.includes('likely a faucet issue'))).toBe(true)
      expect(report.suggestions.some(s => s.includes('without accessibility explanation'))).toBe(false)
    })

    it('marque les avertissements agrégés comme insufficiently segmented', () => {
      const runs: QARunRecord[] = []
      for (let i = 0; i < 8; i++) runs.push(cellRun({ cohort: 'QA-MID', budget: 90, price: 30, purchased: true, run: `m-${i}` }))
      for (let i = 0; i < 20; i++) runs.push({
        ...cellRun({ cohort: 'QA-MID', budget: 90, price: 30, purchased: true, run: `u-${i}` }),
        cohort: null,
      } as unknown as QARunRecord)
      const report = analyze(runs)
      expect(report.suggestions.some(s => s.includes('[insufficiently segmented]'))).toBe(true)
    })

    it('compte budget_limited_runs par cohorte depuis budget_blocked_price', () => {
      const runs: QARunRecord[] = []
      for (let i = 0; i < 10; i++) runs.push(cellRun({ cohort: 'QA-FRESH', budget: 20, price: 30, purchased: false, essenceBefore: 100, budgetLimited: true, blockedAt: 30, run: `f-${i}` }))
      const report = analyze(runs)
      const fresh = report.shop.real?.cohorts.find(c => c.cohort === 'QA-FRESH')
      expect(fresh?.budget_limited_runs).toBe(10)
      expect(fresh?.price_points.find(p => p.price === 30)?.budget_limited_runs).toBe(10)
    })
  })
})

describe('QA Shop Full Corpus & Budget Generations (#1322)', () => {
  function corpusRun(opts: {
    run: string
    fights?: number
    purchased?: boolean
    cohort?: { name: string; essence_budget: number | null } | null
  }): RunRecord {
    return {
      date: '2026-10-26',
      run: opts.run,
      character: 'QA-MID',
      fights: Array.from({ length: opts.fights ?? 0 }, () => ({
        result: 'victory' as const,
        xp: 100,
        fight_duration_ms: 5000,
      })),
      errors: [],
      cohort: opts.cohort ?? null,
      shop: {
        visited: true,
        essence_before: 60,
        purchased: opts.purchased ?? false,
        cost: opts.purchased ? 24 : null,
        item_rarity: opts.purchased ? 'UNCOMMON' : null,
      },
      shop_data: {
        offers: [{ name: 'Marchandise', rarity: 'common', price: 24 }],
        purchased_offer: opts.purchased ? 0 : null,
      },
    }
  }

  it('compte un run sans combat avec achat dans runs_with_purchase', () => {
    const runs: RunRecord[] = [
      corpusRun({ run: 'no-fight-buy', fights: 0, purchased: true }),
      corpusRun({ run: 'fight-buy', fights: 1, purchased: true }),
    ]

    const analysis = computeShopRealAnalysis(runs)

    expect(analysis).not.toBeNull()
    expect(analysis?.runs_with_shop_data).toBe(2)
    expect(analysis?.runs_with_purchase).toBe(2)
    expect(analysis?.real_purchase_rate).toBe(1)
  })

  it('garde une seule ligne QA-MID avec le budget du dernier run et ses générations', () => {
    const runs: RunRecord[] = [
      corpusRun({ run: 'mid-150', cohort: { name: 'QA-MID', essence_budget: 150 } }),
      corpusRun({ run: 'mid-40', cohort: { name: 'QA-MID', essence_budget: 40 } }),
    ]

    const analysis = computeShopRealAnalysis(runs)

    expect(analysis?.cohorts).toHaveLength(1)
    const mid = analysis?.cohorts[0]
    expect(mid?.cohort).toBe('QA-MID')
    expect(mid?.essence_budget).toBe(40)
    expect(mid?.budget_generations).toEqual([
      { essence_budget: 150, runs: 1 },
      { essence_budget: 40, runs: 1 },
    ])
  })

  it('le source analyse le corpus complet et expose les générations de budget', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('computeShopRealAnalysis(stats)')
    expect(source).toContain('computeShopSimulatedAnalysis(stats)')
    expect(source).toContain('budget_generations')
    expect(source).not.toContain('computeShopRealAnalysis(validRuns)')
    expect(source).not.toContain('computeShopSimulatedAnalysis(validRuns)')
    expect(source).not.toContain('essence_budget: group[0]?.cohort?.essence_budget')
  })
})

describe('QA Shop Funnel (#1300)', () => {
  const FRESH = { name: 'QA-FRESH', essence_budget: 50 }
  let funnelRunSeq = 0

  function funnelRun(opts: {
    cohort?: { name: string; essence_budget: number | null } | null
    locked?: boolean
    essenceBefore?: number | null
    prices?: number[]
    purchased?: boolean
  }): RunRecord {
    funnelRunSeq++
    const cohort = opts.cohort === undefined ? FRESH : opts.cohort
    return {
      date: '2026-10-19', run: `funnel-${funnelRunSeq}`, character: 'QA-FRESH', fights: [], errors: [],
      cohort,
      shop: {
        visited: opts.locked !== true,
        offers_count: opts.prices?.length ?? 0,
        skipped: opts.locked === true,
        skip_reason: opts.locked === true ? 'shop requires LVL 5' : null,
        essence_before: opts.essenceBefore ?? null,
        essence_after: opts.essenceBefore ?? null,
        purchased: opts.purchased ?? false,
        cost: null,
        item_rarity: null,
      },
      shop_data: {
        offers: (opts.prices ?? []).map((price, index) => ({ name: `offer-${index}`, rarity: 'rare', price })),
        purchased_offer: opts.purchased ? 0 : null,
        essence_after_purchase: null,
        essence_budget: cohort?.essence_budget ?? null,
        budget_limited: false,
        budget_blocked_price: null,
      },
    }
  }

  function lockedFreshRuns(count: number): RunRecord[] {
    return Array.from({ length: count }, () => funnelRun({ locked: true }))
  }

  function unaffordableFreshRuns(): RunRecord[] {
    return [
      funnelRun({ essenceBefore: 3.44, prices: [30, 88, 50] }),
      funnelRun({ essenceBefore: 6.29, prices: [30, 88, 50] }),
    ]
  }

  it('expose les runs verrouillés et inabordables au lieu de les ignorer', () => {
    const analysis = computeShopRealAnalysis([...lockedFreshRuns(10), ...unaffordableFreshRuns()])

    expect(analysis).not.toBeNull()
    expect(analysis?.runs_with_shop_data).toBe(2)
    expect(analysis?.runs_with_purchase).toBe(0)
    expect(analysis?.real_purchase_rate).toBe(0)
    expect(analysis?.funnel).toMatchObject({
      shop_visits: 12,
      shop_locked_runs: 10,
      no_offer_runs: 0,
      unaffordable_runs: 2,
      affordable_runs: 0,
      purchasable_within_budget_runs: 0,
    })
    expect(analysis).toMatchObject({
      shop_visits: 12,
      shop_locked_runs: 10,
      unaffordable_runs: 2,
    })

    const fresh = analysis?.cohorts.find(c => c.cohort === 'QA-FRESH')
    expect(fresh).toMatchObject({
      runs_with_shop_data: 2,
      runs_with_purchase: 0,
      real_purchase_rate: 0,
    })
    expect(fresh?.funnel).toMatchObject({
      shop_visits: 12,
      shop_locked_runs: 10,
      unaffordable_runs: 2,
      affordable_runs: 0,
    })
    expect(fresh).toMatchObject({
      shop_visits: 12,
      shop_locked_runs: 10,
      unaffordable_runs: 2,
      affordable_runs: 0,
    })
  })

  it('la suggestion lit le funnel FRESH au lieu de conclure à une mesure manquante', () => {
    const unsegmented = Array.from({ length: 8 }, () =>
      funnelRun({ cohort: null, essenceBefore: 435, prices: [30, 88, 50], purchased: true }))
    const analysis = computeShopRealAnalysis([...unsegmented, ...lockedFreshRuns(10), ...unaffordableFreshRuns()])

    expect(analysis?.runs_with_shop_data).toBe(10)
    const suggestions = shopRealSuggestions(analysis)
    expect(suggestions.some(s => s.includes('shop hors de portée à ce stade (2 runs sous le prix plancher)'))).toBe(true)
    expect(suggestions.some(s => s.includes('measurement pending'))).toBe(false)
  })

  it('expose aussi le funnel dans l\'analyse simulée', () => {
    const analysis = computeShopSimulatedAnalysis([
      ...lockedFreshRuns(10),
      funnelRun({ essenceBefore: 3.44, prices: [30, 88, 50] }),
    ])

    expect(analysis).not.toBeNull()
    expect(analysis?.funnel).toMatchObject({
      shop_visits: 11,
      shop_locked_runs: 10,
      unaffordable_runs: 1,
      affordable_runs: 0,
    })
    expect(analysis?.funnel.purchasable_within_budget_runs).toBe(analysis?.would_purchase_runs)
  })

  it('le source expose ShopFunnel sur les analyses réelle, simulée et par cohorte', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('interface ShopFunnel')
    expect(source).toContain('computeShopFunnel(shopResultRuns)')
    expect(source).toContain('computeShopFunnel(group)')
    expect(source).toContain('funnel: ShopFunnel')
    expect(source).toContain('shop_locked_runs')
    expect(source).toContain('unaffordable_runs')
    expect(source).toContain('shop hors de portée à ce stade')
  })
})

describe('QA Win-Rate Trend Alert Min Fights (#1229)', () => {
  function makeRun(id: string, result: 'victory' | 'defeat', fightsPerRun = 1): RunRecord {
    return {
      date: `2026-10-18-${id}`, run: id, character: 'QA-PERSI',
      fights: Array.from({ length: fightsPerRun }, () => ({ result, xp: 100, fight_duration_ms: 5000 })),
      errors: [],
    }
  }

  it('aucune alerte de tendance win-rate sur 3 runs x 1 combat perdant', () => {
    const runs = [makeRun('r1', 'defeat'), makeRun('r2', 'defeat'), makeRun('r3', 'defeat')]
    expect(computeWinRateTrendAlerts(runs)).toEqual([])
  })

  it('ignore la chute 48% → 0% (last 5) quand la fenêtre ne porte que 5 combats', () => {
    const runs: RunRecord[] = [
      ...Array.from({ length: 10 }, (_, i) => makeRun(`w${i}`, 'victory')),
      ...Array.from({ length: 5 }, (_, i) => makeRun(`l${i}`, 'defeat')),
    ]
    expect(computeWinRateTrendAlerts(runs)).toEqual([])
  })

  it('declenche l alerte declining quand la fenetre last_5 porte au moins 10 combats', () => {
    const runs: RunRecord[] = [
      ...Array.from({ length: 5 }, (_, i) => makeRun(`w${i}`, 'victory', 2)),
      ...Array.from({ length: 5 }, (_, i) => makeRun(`l${i}`, 'defeat', 2)),
    ]
    expect(computeWinRateTrendAlerts(runs)).toContain('declining')
  })

  it('expose fights_count sur la fenetre de tendance', () => {
    const runs = [makeRun('r1', 'victory', 3)]
    expect(computeTrendWindowMirror(runs, 1, 'last_1')!.fights_count).toBe(3)
  })

  it('analyze-qa-stats.ts source contract (#1229): exige MIN_TREND_FIGHTS avant les alertes de tendance', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('MIN_TREND_FIGHTS')
    expect(source).toContain('fights_count')
  })
})

describe('QA Equipment Name Sanitization Contract (#710)', () => {
  it('rejects emoji-only and variation-selector-only names', () => {
    expect(isValidEquippedItemName('⚔️')).toBe(false)
    expect(isValidEquippedItemName('🛡️')).toBe(false)
    expect(isValidEquippedItemName('🔮')).toBe(false)
    expect(isValidEquippedItemName('\uFE0F')).toBe(false)
    expect(isValidEquippedItemName('️')).toBe(false)
  })

  it('rejects empty and EMPTY slot markers', () => {
    expect(isValidEquippedItemName('')).toBe(false)
    expect(isValidEquippedItemName('EMPTY')).toBe(false)
    expect(isValidEquippedItemName('  ')).toBe(false)
  })

  it('rejects inventory group labels that the body-text fallback captures as item names', () => {
    expect(isValidEquippedItemName('WEAPONS')).toBe(false)
    expect(isValidEquippedItemName('ARMOR')).toBe(false)
    expect(isValidEquippedItemName('ACCESSORIES')).toBe(false)
    expect(isValidEquippedItemName('⚔️ WEAPONS')).toBe(false)
    expect(isValidEquippedItemName('🛡️ ARMOR')).toBe(false)
    expect(isValidEquippedItemName('💍 ACCESSORIES')).toBe(false)
  })

  it('rejects singular slot fallback labels captured next to the equipped icon (#1283)', () => {
    expect(isValidEquippedItemName('WEAPON')).toBe(false)
    expect(isValidEquippedItemName('ACCESSORY')).toBe(false)
    expect(isValidEquippedItemName('ARMOR')).toBe(false)
    expect(isValidEquippedItemName('⚔️ WEAPON')).toBe(false)
    expect(isValidEquippedItemName('💍 ACCESSORY')).toBe(false)
  })

  it('sanitizes leading emoji/variation-selector remnants and accepts real item names', () => {
    expect(sanitizeEquippedItemName('\uFE0F ARMOR')).toBe('ARMOR')
    expect(isValidEquippedItemName('\uFE0F ARMOR')).toBe(false) // group label after sanitize
    expect(isValidEquippedItemName('Iron Sword')).toBe(true)
    expect(isValidEquippedItemName('Leather Vest')).toBe(true)
    expect(isValidEquippedItemName('Voidreaper')).toBe(true)
    expect(isValidEquippedItemName('Heaven\'s Edge')).toBe(true)
  })

  it('strips the unequip button × from names rendered on the same line', () => {
    expect(sanitizeEquippedItemName('Iron Sword ×')).toBe('Iron Sword')
    expect(sanitizeEquippedItemName('⚔️ Iron Sword ×')).toBe('Iron Sword')
    expect(isValidEquippedItemName('Iron Sword ×')).toBe(true)
  })

  it('filters corrupted names out of computeEquipmentAnalysis (mirror of analyzer #710)', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-08-16', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_equipment: [
          { slot: 'shield', name: '\uFE0F ARMOR' },
          { slot: 'weapon', name: 'Iron Sword' },
        ],
        lootbox_equipment: [
          { slot: 'accessory', name: 'ACCESSORIES' },
        ],
      },
      {
        date: '2026-08-16', run: 'r2', character: 'C2', fights: [], errors: [],
        initial_equipment: [
          { slot: 'armor', name: '⚔️' },
        ],
      },
    ]
    const result = computeEquipmentAnalysis(runs)
    expect(result).not.toBeNull()
    expect(result!.runs_with_data).toBe(1)
    expect(result!.unique_item_count).toBe(1)
    expect(result!.item_names).toEqual(['Iron Sword'])
  })

  it('returns null when every equipment name is corrupted', () => {
    const runs: RunRecord[] = [
      {
        date: '2026-08-16', run: 'r1', character: 'C1', fights: [], errors: [],
        initial_equipment: [{ slot: 'armor', name: '️ ARMOR' }],
      },
    ]
    expect(computeEquipmentAnalysis(runs)).toBeNull()
  })
})

describe('QA Bot Equipment Parse Contract (#710)', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  function requireAsyncFunction(name: string): string {
    const fn = extractAsyncFunction(qaBotSource, name)
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
    return fn
  }

  it('parseEquippedItems suppresses the inventory overlay handler before opening inventory and re-arms on every exit (#710)', () => {
    const fn = requireAsyncFunction('parseEquippedItems')
    const setIdx = fn.indexOf('suppressInventoryHandler = true')
    expect(setIdx).toBeGreaterThan(-1)
    // The flag must be armed before any attempt to open/read the inventory.
    const clickIdx = fn.indexOf('invBtn.click()')
    expect(setIdx).toBeLessThan(clickIdx)
    const afterSet = fn.slice(setIdx)
    const returnsAfter = (afterSet.match(/return /g) || []).length
    const unsets = (afterSet.match(/suppressInventoryHandler = false/g) || []).length
    expect(returnsAfter).toBeGreaterThan(0)
    expect(unsets).toBe(returnsAfter)
  })

  it('parseEquippedItems skips the button click when the inventory overlay is already open (#710)', () => {
    const fn = requireAsyncFunction('parseEquippedItems')
    expect(fn).toContain("page.locator('.inventory-overlay').first().isVisible")
    expect(fn).toContain('alreadyOpen')
  })

  it('parseEquippedItems reads equipped names from .inv-loadout-item-name and .inv-loadout-slot.filled (current InventoryPanel DOM)', () => {
    const fn = requireAsyncFunction('parseEquippedItems')
    expect(fn).toContain("'.inv-loadout-slot.filled'")
    expect(fn).toContain("'.inv-loadout-item-name'")
    expect(fn).toContain("'.inv-loadout-slot-icon'")
  })

  it('parseStreak suppresses the inventory overlay handler before opening inventory and re-arms on every exit (#710)', () => {
    const fn = requireAsyncFunction('parseStreak')
    const setIdx = fn.indexOf('suppressInventoryHandler = true')
    expect(setIdx).toBeGreaterThan(-1)
    const clickIdx = fn.indexOf('invBtn.click()')
    expect(setIdx).toBeLessThan(clickIdx)
    const afterSet = fn.slice(setIdx)
    const returnsAfter = (afterSet.match(/return /g) || []).length
    const unsets = (afterSet.match(/suppressInventoryHandler = false/g) || []).length
    expect(returnsAfter).toBeGreaterThan(0)
    expect(unsets).toBe(returnsAfter)
  })

  it('parseEquippedItemsFromBody sanitizes names and rejects group labels before pushing items (#710)', () => {
    const fn = requireAsyncFunction('parseEquippedItemsFromBody')
    expect(fn).toContain('sanitizeItemName')
    expect(fn).toContain('isEquipmentGroupLabel')
    // The group-label set lives at module scope (before parseEquippedItems) and
    // the fallback must reject both the label words and their emoji-prefixed forms.
    const helpersStart = qaBotSource.indexOf('const EQUIPMENT_GROUP_LABELS')
    expect(helpersStart).toBeGreaterThan(-1)
    const helpersBlock = qaBotSource.slice(helpersStart, helpersStart + 400)
    expect(helpersBlock).toContain('WEAPONS')
    expect(helpersBlock).toContain('ARMOR')
    expect(helpersBlock).toContain('ACCESSORIES')
  })

  it('parseEquippedItemsFromBody logs the EQUIPPED section text when it yields nothing (#710)', () => {
    const fn = requireAsyncFunction('parseEquippedItemsFromBody')
    expect(fn).toContain('EQUIPPED section')
  })

  it('parseEquippedItemsFromBody peeks the next line for the item name when the icon line has no text (#710)', () => {
    const fn = requireAsyncFunction('parseEquippedItemsFromBody')
    expect(fn).toContain('next')
    expect(fn).toContain('lines[li')
  })

  it('analyze-qa-stats.ts filters corrupted equipment names before aggregating (#710)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('isValidEquippedItemName')
    expect(source).toContain('EQUIPMENT_GROUP_LABELS')
    expect(source).toContain('filter')
  })

  it('qa-bot rejects singular slot fallback labels and skips them when peeking the next line (#1283)', () => {
    expect(qaBotSource).toContain('EQUIPMENT_SLOT_FALLBACK_LABELS')
    expect(qaBotSource).toContain('isSlotFallbackLabel')
    const fallbackStart = qaBotSource.indexOf('const EQUIPMENT_SLOT_FALLBACK_LABELS')
    expect(fallbackStart).toBeGreaterThan(-1)
    const fallbackBlock = qaBotSource.slice(fallbackStart, fallbackStart + 200)
    expect(fallbackBlock).toContain('WEAPON')
    expect(fallbackBlock).toContain('ACCESSORY')

    const isValidFnStart = qaBotSource.indexOf('function isValidItemName(')
    expect(isValidFnStart).toBeGreaterThan(-1)
    const isValidFn = qaBotSource.slice(isValidFnStart, qaBotSource.indexOf('}', isValidFnStart) + 1)
    expect(isValidFn).toContain('isSlotFallbackLabel')

    const bodyFn = requireAsyncFunction('parseEquippedItemsFromBody')
    expect(bodyFn).toContain('isSlotFallbackLabel')
  })

  it('analyze-qa-stats.ts excludes singular slot fallback labels from equipment_analysis (#1283)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('EQUIPMENT_SLOT_FALLBACK_LABELS')
    expect(source).toContain('WEAPON')
    expect(source).toContain('ACCESSORY')
  })
})

describe('QA Bot Progression Curve Capture (#1283)', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  it('declares progression_curve in the run record', () => {
    expect(qaBotSource).toContain('progression_curve: null')
  })

  it('reads the ExperienceBar XP text and stores the captured curve', () => {
    expect(qaBotSource).toContain('.xp-text')
    expect(qaBotSource).toContain('parseProgressionCurve')
    expect(qaBotSource).toMatch(/runRecord\.progression_curve\s*=/)
  })
})

describe('QA Recent-Window Alert Analysis (#730)', () => {
  describe('computeRecentErrorCounts', () => {
    it('uses only the last 30 runs so stale all-time failures do not trigger alerts', () => {
      const runs: RunRecord[] = []
      for (let i = 0; i < 20; i++) {
        runs.push({ date: '2026-08-18', run: `old-${i}`, character: 'C', fights: [], errors: ['boom'] })
      }
      for (let i = 0; i < 30; i++) {
        runs.push({
          date: '2026-08-18', run: `new-${i}`, character: 'C',
          fights: [{ result: 'victory', xp: 90, fight_duration_ms: 1000 }],
          errors: [],
        })
      }
      const counts = computeRecentErrorCounts(runs)
      expect(counts.recent_runs).toBe(30)
      expect(counts.error_runs).toBe(0)
      expect(counts.halfway_runs).toBe(0)
    })

    it('flags errors when the recent window itself has a high failure rate', () => {
      const runs: RunRecord[] = []
      for (let i = 0; i < 12; i++) {
        runs.push({ date: '2026-08-18', run: `err-${i}`, character: 'C', fights: [], errors: ['timeout'] })
      }
      for (let i = 0; i < 18; i++) {
        runs.push({
          date: '2026-08-18', run: `ok-${i}`, character: 'C',
          fights: [{ result: 'victory', xp: 90, fight_duration_ms: 1000 }],
          errors: [],
        })
      }
      const counts = computeRecentErrorCounts(runs)
      expect(counts.recent_runs).toBe(30)
      expect(counts.error_runs).toBe(12)
      expect(counts.error_runs / counts.recent_runs).toBeGreaterThan(0.3)
    })

    it('counts halfway (partial) runs separately in the recent window', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-18', run: 'partial', character: 'C',
          fights: [{ result: 'victory', xp: 90, fight_duration_ms: 1000 }],
          errors: ['mid-run failure'],
        },
        {
          date: '2026-08-18', run: 'ok', character: 'C',
          fights: [{ result: 'victory', xp: 90, fight_duration_ms: 1000 }],
          errors: [],
        },
      ]
      const counts = computeRecentErrorCounts(runs)
      expect(counts.halfway_runs).toBe(1)
      expect(counts.error_runs).toBe(0)
    })

    it('returns zero counts when there are no runs at all', () => {
      const counts = computeRecentErrorCounts([])
      expect(counts.recent_runs).toBe(0)
      expect(counts.error_runs).toBe(0)
      expect(counts.halfway_runs).toBe(0)
    })
  })

  describe('computeRecentIdleWinRate', () => {
    it('computes the win rate over the last 15 runs that have idle data, ignoring older eras', () => {
      const runs: RunRecord[] = []
      for (let i = 0; i < 5; i++) {
        runs.push({
          date: '2026-08-18', run: `old-${i}`, character: 'C', fights: [], errors: [],
          idle_fights: [{ result: 'defeat', xp: 10, essence: 0 }],
        })
      }
      for (let i = 0; i < 10; i++) {
        runs.push({
          date: '2026-08-18', run: `new-w-${i}`, character: 'C', fights: [], errors: [],
          idle_fights: [{ result: 'victory', xp: 20, essence: 0 }],
        })
      }
      for (let i = 0; i < 5; i++) {
        runs.push({
          date: '2026-08-18', run: `new-l-${i}`, character: 'C', fights: [], errors: [],
          idle_fights: [{ result: 'defeat', xp: 10, essence: 0 }],
        })
      }
      const rate = computeRecentIdleWinRate(runs)
      expect(rate).not.toBeNull()
      expect(rate).toBeCloseTo(10 / 15, 5)
    })

    it('returns null when no recent idle data exists', () => {
      const runs: RunRecord[] = [
        { date: '2026-08-18', run: 'r1', character: 'C', fights: [], errors: [] },
      ]
      expect(computeRecentIdleWinRate(runs)).toBeNull()
    })

    it('falls back to legacy idle_runner xp_events when idle_fights is missing', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-18', run: 'legacy1', character: 'C', fights: [], errors: [],
          idle_runner: { xp_events: [{ result: 'VICTORY', xp: 25 }] },
        },
        {
          date: '2026-08-18', run: 'legacy2', character: 'C', fights: [], errors: [],
          idle_runner: { xp_events: [{ result: 'defeat', xp: 10 }] },
        },
      ]
      const rate = computeRecentIdleWinRate(runs)
      expect(rate).not.toBeNull()
      expect(rate).toBe(0.5)
    })
  })

  describe('isStatKey', () => {
    it('treats the six character stats as stat keys', () => {
      for (const key of ['str', 'vit', 'dex', 'luk', 'int', 'foc']) {
        expect(isStatKey(key)).toBe(true)
      }
    })

    it('excludes non-stat counters captured by the structured parse (fights)', () => {
      expect(isStatKey('fights')).toBe(false)
      expect(isStatKey('monster')).toBe(false)
    })
  })

  describe('analyze-qa-stats.ts source contract (#730)', () => {
    it('alerts on a recent error-rate window instead of the all-time cumulative rate', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      // Phase 2.3 (#1387): the recent window only carries COMPLETE runs.
      expect(source).toContain('stats.filter(isBalanceRun).slice(-RECENT_WINDOW_RUNS)')
      expect(source).toContain('recentRuns.filter(isErrorRun)')
      expect(source).toContain('recentRuns.filter(isHalfwayRun)')
    })

    it('gates the PvE XP ratio suggestion behind !pve_analysis.pve_shifted', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('pveAnalysis.total_fights >= 3 && !pveAnalysis.pve_shifted')
    })

    it('expects a PvE XP ratio of 2.0x PvP (#2106)', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('const expectedRatio = 2.0')
    })

    it('skips non-stat keys (fights) in the stats balance suggestions', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('STAT_KEYS.has(key)')
      expect(source).toContain("'str', 'vit', 'dex', 'luk', 'int', 'foc'")
    })

    it('uses a recent idle-data window for the idle win-rate suggestion', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('runsWithIdleData.slice(-RECENT_IDLE_RUNS)')
      expect(source).toContain('collectIdleFights(recentIdleRuns)')
    })

    it('annotates the XP win/loss ratio suggestion as a matchmaking symptom without closed-issue refs', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('matchmaking symptom')
      expect(source).not.toContain('#570/#725')
    })
  })
})

describe('QA Persistent Character Classification (#731)', () => {
  // Mirrors analyze-qa-stats.ts: a persistent run uses the dedicated QA
  // character (character_type === 'persistent'); fresh runs calibrate the
  // first-session experience. Legacy runs have no character_type at all.
  function isPersistentRun(r: RunRecord): boolean {
    return r.character_type === 'persistent'
  }

  interface CharacterTypeBreakdown {
    fresh_runs: number
    persistent_runs: number
    unknown_runs: number
  }

  function computeCharacterTypeBreakdown(runs: RunRecord[]): CharacterTypeBreakdown {
    let fresh = 0
    let persistent = 0
    let unknown = 0
    for (const r of runs) {
      if (r.character_type === 'persistent') persistent++
      else if (r.character_type === 'fresh') fresh++
      else unknown++
    }
    return { fresh_runs: fresh, persistent_runs: persistent, unknown_runs: unknown }
  }

  function computePersistentLevelDistribution(runs: RunRecord[]): Record<string, number> {
    const dist: Record<string, number> = {}
    for (const r of runs) {
      if (r.character_type !== 'persistent') continue
      if (r.final_stats?.level !== null && r.final_stats?.level !== undefined) {
        const key = `lvl-${r.final_stats.level}`
        dist[key] = (dist[key] || 0) + 1
      }
    }
    return dist
  }

  describe('isPersistentRun', () => {
    it('classifies runs with character_type persistent', () => {
      const r: RunRecord = {
        date: '2026-08-18', run: 'r1', character: 'QA-PERSIST', fights: [], errors: [],
        character_type: 'persistent',
      }
      expect(isPersistentRun(r)).toBe(true)
    })

    it('does not classify fresh or legacy runs as persistent', () => {
      const fresh: RunRecord = {
        date: '2026-08-18', run: 'r2', character: 'FRESHWAVE', fights: [], errors: [],
        character_type: 'fresh',
      }
      const legacy: RunRecord = {
        date: '2026-08-18', run: 'r3', character: 'OLDTIMER', fights: [], errors: [],
      }
      expect(isPersistentRun(fresh)).toBe(false)
      expect(isPersistentRun(legacy)).toBe(false)
    })
  })

  describe('computeCharacterTypeBreakdown', () => {
    it('counts fresh, persistent and unknown runs separately', () => {
      const runs: RunRecord[] = [
        { date: '2026-08-18', run: 'p1', character: 'QA-PERSIST', fights: [], errors: [], character_type: 'persistent' },
        { date: '2026-08-18', run: 'p2', character: 'QA-PERSIST', fights: [], errors: [], character_type: 'persistent' },
        { date: '2026-08-18', run: 'f1', character: 'FRESHGUY', fights: [], errors: [], character_type: 'fresh' },
        { date: '2026-08-18', run: 'legacy', character: 'OLDTIMER', fights: [], errors: [] },
      ]
      const breakdown = computeCharacterTypeBreakdown(runs)
      expect(breakdown.persistent_runs).toBe(2)
      expect(breakdown.fresh_runs).toBe(1)
      expect(breakdown.unknown_runs).toBe(1)
    })

    it('returns zeros for empty input', () => {
      expect(computeCharacterTypeBreakdown([])).toEqual({
        fresh_runs: 0,
        persistent_runs: 0,
        unknown_runs: 0,
      })
    })
  })

  describe('computePersistentLevelDistribution', () => {
    it('only includes persistent runs so mid-game levels are visible (#712)', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-08-18', run: 'p1', character: 'QA-PERSIST', fights: [], errors: [],
          character_type: 'persistent', final_stats: { level: 15, xp: 0, wins: null, losses: null },
        },
        {
          date: '2026-08-18', run: 'p2', character: 'QA-PERSIST', fights: [], errors: [],
          character_type: 'persistent', final_stats: { level: 22, xp: 0, wins: null, losses: null },
        },
        {
          date: '2026-08-18', run: 'f1', character: 'FRESHGUY', fights: [], errors: [],
          character_type: 'fresh', final_stats: { level: 5, xp: 0, wins: null, losses: null },
        },
      ]
      expect(computePersistentLevelDistribution(runs)).toEqual({ 'lvl-15': 1, 'lvl-22': 1 })
    })

    it('returns an empty object when no persistent run has a final level', () => {
      const runs: RunRecord[] = [
        { date: '2026-08-18', run: 'f1', character: 'FRESHGUY', fights: [], errors: [], character_type: 'fresh', final_stats: { level: 5, xp: 0, wins: null, losses: null } },
      ]
      expect(computePersistentLevelDistribution(runs)).toEqual({})
    })
  })

  describe('analyze-qa-stats.ts source contract (#731)', () => {
    it('exposes character_type classification, breakdown and persistent level distribution', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('character_type')
      expect(source).toContain('isPersistentRun')
      expect(source).toContain('character_type_breakdown')
      expect(source).toContain('persistent_level_distribution')
    })
  })

  describe('qa-bot.mjs source contract (#731)', () => {
    const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

    it('implements conditional persistent-character creation with a fixed name', () => {
      expect(qaBotSource).toContain('loginOrCreatePersistentCharacter')
      expect(qaBotSource).toContain('createCharacterWithName')
    })

    it('records character_type on run records (persistent vs fresh)', () => {
      expect(qaBotSource).toContain('character_type')
      expect(qaBotSource).toContain("runRecord.character_type = 'persistent'")
      expect(qaBotSource).toContain("runRecord.character_type = 'fresh'")
    })

    it('skips character replacement when the persistent fighter is exhausted', () => {
      // The persistent character must never be swapped for a random fresh one
      // mid-run, otherwise its accumulated equipment/streak/essence is lost.
      expect(qaBotSource).toContain("runRecord.character_type === 'persistent'")
    })

    it('reuses the same-day fresh fighter instead of recreating it on every run (#1241)', () => {
      expect(qaBotSource).toContain('resolveReusableDailyCharacter(state, runKey)')
      expect(qaBotSource).toContain('savedDailyCharacterName')
      expect(qaBotSource).toContain('character_type: runRecord.character_type')
    })

    it('keeps the fresh fighter when its energy is exhausted (#1241)', () => {
      expect(qaBotSource).toContain('shouldReplaceExhaustedCharacter(runRecord.character_type)')
    })

    it('respects the weekly fresh-character day for first-session calibration', () => {
      expect(qaBotSource).toContain('getZonedWeekday')
      expect(qaBotSource).toContain('config.freshCharacterDay')
    })

    it('persists generation, created_at and the reset flag for controlled reset', () => {
      expect(qaBotSource).toContain('persistent_generation')
      expect(qaBotSource).toContain('persistent_created_at')
      expect(qaBotSource).toContain('persistent_reset_ready')
    })

    it('resets the persistent fighter once it reaches the configured max level', () => {
      expect(qaBotSource).toContain('config.persistentCharacterMaxLevel')
    })
  })
})

describe('QA Idle Essence Per-Fight (#773)', () => {
  interface IdleFightRecordWithEssence {
    result: 'victory' | 'defeat'
    xp: number | null
    essence: number | null
    monster?: string | null
  }

  interface IdleEssenceRun {
    date: string
    run: string
    character: string
    fights: FightRecord[]
    idle_fights?: IdleFightRecordWithEssence[]
    idle_runner?: { xp_events?: Array<{ result?: string; xp?: number; monster?: string; essence?: number | null }> }
    essence?: { flow?: { idle_gained?: number | null } }
    errors: string[]
  }

  function collectIdleFightsForTest(runs: IdleEssenceRun[]): IdleFightRecordWithEssence[] {
    const fights: IdleFightRecordWithEssence[] = []
    for (const r of runs) {
      if (r.idle_fights && r.idle_fights.length > 0) {
        fights.push(...r.idle_fights)
      } else if (r.idle_runner?.xp_events?.length) {
        for (const evt of r.idle_runner.xp_events) {
          fights.push({
            result: evt.result?.toUpperCase().includes('VICTORY') ? 'victory' : 'defeat',
            xp: evt.xp ?? null,
            essence: (evt as { essence?: number | null }).essence ?? null,
            monster: evt.monster ?? null,
          })
        }
      }
    }
    return fights
  }

  function computeIdleAnalysisForTest(runs: IdleEssenceRun[]): { avg_idle_essence_per_fight: number; total_idle_essence: number; runs_with_idle_data: number; total_idle_fights: number } | null {
    const runsWithIdleData = runs.filter(r =>
      (r.idle_fights && r.idle_fights.length > 0) ||
      (r.idle_runner?.xp_events && r.idle_runner.xp_events.length > 0)
    )
    const allIdleFights = collectIdleFightsForTest(runsWithIdleData)
    if (runsWithIdleData.length === 0 || allIdleFights.length === 0) return null
    const idleEssenceFights = allIdleFights.filter((f): f is IdleFightRecordWithEssence & { essence: number } => f.essence !== null)
    if (idleEssenceFights.length > 0) {
      const total = idleEssenceFights.reduce((s, f) => s + f.essence, 0)
      return {
        runs_with_idle_data: runsWithIdleData.length,
        total_idle_fights: allIdleFights.length,
        avg_idle_essence_per_fight: Math.round((total / idleEssenceFights.length) * 100) / 100,
        total_idle_essence: Math.round(total * 100) / 100,
      }
    }
    const flowTotals = runsWithIdleData
      .map(r => r.essence?.flow?.idle_gained)
      .filter((v): v is number => typeof v === 'number')
    const totalFromFlow = flowTotals.reduce((s, v) => s + v, 0)
    const avgFromFlow = allIdleFights.length > 0 ? Math.round((totalFromFlow / allIdleFights.length) * 100) / 100 : 0
    return {
      runs_with_idle_data: runsWithIdleData.length,
      total_idle_fights: allIdleFights.length,
      avg_idle_essence_per_fight: Number.isFinite(avgFromFlow) ? avgFromFlow : 0,
      total_idle_essence: Number.isFinite(totalFromFlow) ? Math.round(totalFromFlow * 100) / 100 : 0,
    }
  }

  it('computes avg and total from per-fight essence when available', () => {
    const runs: IdleEssenceRun[] = [
      {
        date: '2026-08-23', run: 'r1', character: 'A', fights: [], errors: [],
        idle_fights: [
          { result: 'victory', xp: 45, essence: 0.12, monster: 'wraith' },
          { result: 'victory', xp: 47, essence: 0.12, monster: 'slime' },
          { result: 'victory', xp: 44, essence: 0.04, monster: 'goblin' },
        ],
      },
    ]
    const result = computeIdleAnalysisForTest(runs)
    expect(result).not.toBeNull()
    expect(result!.total_idle_essence).toBeCloseTo(0.28, 2)
    expect(result!.avg_idle_essence_per_fight).toBeCloseTo(0.09, 2)
    expect(Number.isFinite(result!.avg_idle_essence_per_fight)).toBe(true)
  })

  it('falls back to flow.idle_gained when per-fight essence is null (avoids NaN)', () => {
    const runs: IdleEssenceRun[] = [
      {
        date: '2026-08-23', run: 'r1', character: 'A', fights: [], errors: [],
        idle_fights: [
          { result: 'victory', xp: 45, essence: null, monster: 'wraith' },
          { result: 'victory', xp: 47, essence: null, monster: 'slime' },
          { result: 'victory', xp: 44, essence: null, monster: 'goblin' },
        ],
        essence: { flow: { idle_gained: 0.24 } },
      },
    ]
    const result = computeIdleAnalysisForTest(runs)
    expect(result).not.toBeNull()
    expect(Number.isFinite(result!.avg_idle_essence_per_fight)).toBe(true)
    expect(Number.isNaN(result!.avg_idle_essence_per_fight)).toBe(false)
    expect(result!.total_idle_essence).toBeCloseTo(0.24, 2)
    expect(result!.avg_idle_essence_per_fight).toBeCloseTo(0.08, 2)
  })

  it('returns 0/0 not NaN/null when no per-fight and no flow data', () => {
    const runs: IdleEssenceRun[] = [
      {
        date: '2026-08-23', run: 'r1', character: 'A', fights: [], errors: [],
        idle_fights: [
          { result: 'victory', xp: 45, essence: null, monster: 'wraith' },
        ],
      },
    ]
    const result = computeIdleAnalysisForTest(runs)
    expect(result).not.toBeNull()
    expect(Number.isFinite(result!.avg_idle_essence_per_fight)).toBe(true)
    expect(Number.isFinite(result!.total_idle_essence)).toBe(true)
    expect(result!.avg_idle_essence_per_fight).toBe(0)
    expect(result!.total_idle_essence).toBe(0)
  })

  it('handles legacy idle_runner xp_events with essence', () => {
    const runs: IdleEssenceRun[] = [
      {
        date: '2026-08-23', run: 'r1', character: 'A', fights: [], errors: [],
        idle_runner: { xp_events: [{ result: 'VICTORY', xp: 45, monster: 'goblin', essence: 0.11 }] },
      },
    ]
    const result = computeIdleAnalysisForTest(runs)
    expect(result).not.toBeNull()
    expect(result!.total_idle_essence).toBeCloseTo(0.11, 2)
  })

  describe('analyze-qa-stats.ts source contract (#773)', () => {
    it('collectIdleFights preserves essence and idleAnalysis falls back to flow without NaN', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('idleEssenceFights')
      expect(source).toContain('flow.idle_gained')
      expect(source).toContain('Number.isFinite')
      expect(source).toContain('essence')
    })
  })

  describe('qa-bot.mjs source contract (#773)', () => {
    const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

    it('observeIdleCombat or run() captures essence per idle fight (not just xp)', () => {
      expect(qaBotSource).toContain('essence')
      expect(qaBotSource).toContain('idle_fights')
      const hasEssencePerFight = qaBotSource.includes('essence:') && qaBotSource.includes('idle_fights')
      expect(hasEssencePerFight).toBe(true)
    })

    it('distributes essence_before/after delta across idle_fights when per-fight ticker unavailable', () => {
      expect(qaBotSource).toContain('before_idle')
      expect(qaBotSource).toContain('after_idle')
      expect(qaBotSource).toContain('idle_gained')
    })

    it('run() assigns essence to each idle_fight entry (weighted by victory/defeat)', () => {
      expect(qaBotSource).toMatch(/idle_fights.*essence|essence.*idle_fights/s)
    })
  })
})

describe('QA Freshness-Gated Idle Suggestion (#858)', () => {
  function isErrorRunLocal(r: RunRecord): boolean {
    return !!r.errors && r.errors.length > 0 && (!r.fights || r.fights.length === 0)
  }

  function computeTrailingErrorRuns(runs: RunRecord[]): number {
    let trailing = 0
    for (let i = runs.length - 1; i >= 0; i--) {
      if (isErrorRunLocal(runs[i])) trailing++
      else break
    }
    return trailing
  }

  interface DataFreshnessLocal {
    last_valid_run_at: string | null
    trailing_error_runs: number
    stale: boolean
  }

  function computeDataFreshnessLocal(runs: RunRecord[]): DataFreshnessLocal {
    const trailing = computeTrailingErrorRuns(runs)
    const lastValid = [...runs].reverse().find(r => !isErrorRunLocal(r))
    return {
      last_valid_run_at: lastValid?.date ?? null,
      trailing_error_runs: trailing,
      stale: trailing >= 10,
    }
  }

  function collectIdleFightsLocal(runs: RunRecord[]): IdleFightRecord[] {
    const fights: IdleFightRecord[] = []
    for (const r of runs) {
      if (r.idle_fights && r.idle_fights.length > 0) {
        fights.push(...r.idle_fights)
      } else if (r.idle_runner?.xp_events?.length) {
        for (const evt of r.idle_runner.xp_events) {
          fights.push({
            result: evt.result?.toUpperCase().includes('VICTORY') ? 'victory' : 'defeat',
            xp: evt.xp ?? null,
            essence: null,
            monster: evt.monster ?? null,
          })
        }
      }
    }
    return fights
  }

  function computeIdleSuggestionsGated(
    runsWithIdleData: RunRecord[],
    allIdleWinRate: number,
    trailingErrorRuns: number,
  ): string[] {
    const suggestions: string[] = []
    const recentIdleRuns = runsWithIdleData.slice(-15)
    const recentIdleFights = collectIdleFightsLocal(recentIdleRuns)
    const recentIdleWinRate = recentIdleFights.length > 0
      ? recentIdleFights.filter(f => f.result === 'victory').length / recentIdleFights.length
      : null
    const isStale = trailingErrorRuns >= 10
    if (recentIdleWinRate !== null) {
      if (recentIdleWinRate > 0.9) {
        if (isStale) {
          if (allIdleWinRate < 0.5) {
            return suggestions
          }
          suggestions.push(`[STALE] High idle win rate (${(recentIdleWinRate * 100).toFixed(0)}% over the last ${recentIdleRuns.length} idle runs). Idle monsters may be too weak.`)
        } else {
          suggestions.push(`High idle win rate (${(recentIdleWinRate * 100).toFixed(0)}% over the last ${recentIdleRuns.length} idle runs). Idle monsters may be too weak.`)
        }
      }
      if (recentIdleWinRate < 0.4 && !isStale) {
        suggestions.push(`Low idle win rate (${(recentIdleWinRate * 100).toFixed(0)}% over the last ${recentIdleRuns.length} idle runs). Idle monsters may be too strong.`)
      }
    }
    return suggestions
  }

  function makeIdleRun(id: string, result: 'victory' | 'defeat'): RunRecord {
    return {
      date: `2026-08-18T00:00:00Z-${id}`,
      run: id,
      character: 'C',
      fights: [{ result: 'victory', xp: 90, fight_duration_ms: 1000 }],
      idle_fights: [{ result, xp: 20, essence: 0.1 }],
      errors: [],
    }
  }

  function makeErrorRun(id: string): RunRecord {
    return {
      date: `2026-08-29T00:00:00Z-${id}`,
      run: id,
      character: 'C',
      fights: [],
      errors: ['timeout'],
    }
  }

  describe('computeTrailingErrorRuns', () => {
    it('counts consecutive error runs at the end of the series', () => {
      const runs: RunRecord[] = [
        makeIdleRun('r1', 'victory'),
        makeIdleRun('r2', 'victory'),
        makeErrorRun('e1'),
        makeErrorRun('e2'),
        makeErrorRun('e3'),
      ]
      expect(computeTrailingErrorRuns(runs)).toBe(3)
    })

    it('returns 0 when the last run is valid', () => {
      const runs: RunRecord[] = [
        makeErrorRun('e1'),
        makeIdleRun('r1', 'victory'),
      ]
      expect(computeTrailingErrorRuns(runs)).toBe(0)
    })

    it('returns full length when all runs are errors', () => {
      const runs: RunRecord[] = [makeErrorRun('e1'), makeErrorRun('e2')]
      expect(computeTrailingErrorRuns(runs)).toBe(2)
    })
  })

  describe('computeDataFreshness', () => {
    it('marks stale when trailing_error_runs >=10', () => {
      const runs: RunRecord[] = []
      for (let i = 0; i < 5; i++) runs.push(makeIdleRun(`fresh-${i}`, 'defeat'))
      for (let i = 0; i < 30; i++) runs.push(makeErrorRun(`err-${i}`))
      const freshness = computeDataFreshnessLocal(runs)
      expect(freshness.trailing_error_runs).toBe(30)
      expect(freshness.stale).toBe(true)
      expect(freshness.last_valid_run_at).not.toBeNull()
    })

    it('is not stale when trailing errors are below threshold', () => {
      const runs: RunRecord[] = []
      for (let i = 0; i < 5; i++) runs.push(makeIdleRun(`fresh-${i}`, 'defeat'))
      for (let i = 0; i < 9; i++) runs.push(makeErrorRun(`err-${i}`))
      const freshness = computeDataFreshnessLocal(runs)
      expect(freshness.trailing_error_runs).toBe(9)
      expect(freshness.stale).toBe(false)
    })
  })

  describe('idle suggestion gating', () => {
    it('gates High idle win rate when trailing_error_runs >=10 and fresh WR <50% (suppression)', () => {
      const idleRuns: RunRecord[] = []
      for (let i = 0; i < 15; i++) idleRuns.push(makeIdleRun(`old-win-${i}`, 'victory'))
      const allIdleWinRate = 0.389
      const trailing = 30
      const suggestions = computeIdleSuggestionsGated(idleRuns, allIdleWinRate, trailing)
      expect(suggestions.some(s => s.includes('High idle win rate') && !s.includes('[STALE]'))).toBe(false)
      expect(suggestions.length).toBe(0)
    })

    it('prefixes [STALE] when trailing stale but fresh WR is high (>=50%)', () => {
      const idleRuns: RunRecord[] = []
      for (let i = 0; i < 15; i++) idleRuns.push(makeIdleRun(`old-win-${i}`, 'victory'))
      const allIdleWinRate = 0.65
      const trailing = 15
      const suggestions = computeIdleSuggestionsGated(idleRuns, allIdleWinRate, trailing)
      expect(suggestions.some(s => s.includes('[STALE]') && s.includes('High idle win rate'))).toBe(true)
    })

    it('emits normal High idle win rate when not stale', () => {
      const idleRuns: RunRecord[] = []
      for (let i = 0; i < 15; i++) idleRuns.push(makeIdleRun(`win-${i}`, 'victory'))
      const allIdleWinRate = 0.65
      const trailing = 2
      const suggestions = computeIdleSuggestionsGated(idleRuns, allIdleWinRate, trailing)
      expect(suggestions).toEqual(
        expect.arrayContaining([expect.stringContaining('High idle win rate')]),
      )
      expect(suggestions.some(s => s.includes('[STALE]'))).toBe(false)
    })

    it('does not emit Low idle win rate when stale (gated)', () => {
      const idleRuns: RunRecord[] = []
      for (let i = 0; i < 15; i++) idleRuns.push(makeIdleRun(`loss-${i}`, 'defeat'))
      const allIdleWinRate = 0.3
      const trailing = 12
      const suggestions = computeIdleSuggestionsGated(idleRuns, allIdleWinRate, trailing)
      expect(suggestions.some(s => s.includes('Low idle win rate'))).toBe(false)
    })
  })

  describe('analyze-qa-stats.ts source contract (#858)', () => {
    it('exposes data_freshness with trailing_error_runs and stale flag and gates idle High win rate', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('trailing_error_runs')
      expect(source).toContain('data_freshness')
      expect(source).toContain('stale')
      expect(source).toContain('[STALE]')
      expect(source).toContain('trailing_error_runs + trailing_empty_runs >= FRESHNESS_STALE_RUNS')
      expect(source).toContain('High idle win rate')
    })

    it('bases idle suggestion on freshness-gated window, not all-time cumul', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('runsWithIdleData.slice(-RECENT_IDLE_RUNS)')
      expect(source).toContain('collectIdleFights(recentIdleRuns)')
      expect(source).toContain('idle_win_rate')
      expect(source).toContain('trailing_error_runs')
    })
  })
})

describe('QA Empty-Run Validity & Window Coverage (#1186)', () => {
  function isEmptyRunLocal(r: RunRecord): boolean {
    return (!r.fights || r.fights.length === 0) && (!r.errors || r.errors.length === 0)
  }

  interface DataFreshnessEmpty {
    last_valid_run_at: string | null
    trailing_error_runs: number
    trailing_empty_runs: number
    stale: boolean
  }

  function computeDataFreshnessWithEmpty(runs: RunRecord[]): DataFreshnessEmpty {
    let trailing_error_runs = 0
    let trailing_empty_runs = 0
    let lastValid: RunRecord | undefined
    for (let i = runs.length - 1; i >= 0; i--) {
      const r = runs[i]
      const bad = isErrorRun(r)
      const empty = isEmptyRunLocal(r)
      if (!bad && !empty) {
        lastValid = r
        break
      }
      if (bad) trailing_error_runs++
      else trailing_empty_runs++
    }
    return {
      last_valid_run_at: lastValid?.date ?? null,
      trailing_error_runs,
      trailing_empty_runs,
      stale: trailing_error_runs + trailing_empty_runs >= 10,
    }
  }

  function computeRecentFightCoverage(runs: RunRecord[], windowSize = 30): number {
    return runs.slice(-windowSize).reduce((s, r) => s + (r.fights?.length ?? 0), 0)
  }

  const MIN_RECENT_FIGHTS = 10

  function starveIssues(runs: RunRecord[]): string[] {
    const issues: string[] = []
    const recent = runs.slice(-30)
    const coverage = computeRecentFightCoverage(runs, recent.length)
    if (coverage < MIN_RECENT_FIGHTS) {
      issues.push(`QA window starved: only ${coverage} fights over last ${recent.length} runs — balance signals unreliable`)
    }
    return issues
  }

  function makeFightRun(id: string, fightCount = 5): RunRecord {
    return {
      date: `2026-10-17T14:40:40.472Z-${id}`,
      run: id,
      character: 'QA-PERSI-8',
      fights: Array.from({ length: fightCount }, () => ({ result: 'victory' as const, xp: 100, fight_duration_ms: 5000 })),
      errors: [],
      character_type: 'persistent' as const,
    }
  }

  function makeEmptyRun(id: string): RunRecord {
    return {
      date: `2026-10-17T21:02:42.387Z-${id}`,
      run: id,
      character: 'QA-PERSI-8',
      fights: [],
      skipped_fights: [{ index: 1, reason: 'no_start' }],
      errors: [],
      character_type: 'persistent' as const,
    }
  }

  function makeErrorRunLocal(id: string): RunRecord {
    return {
      date: `2026-10-17T19:01:29.346Z-${id}`,
      run: id,
      character: 'QA-PERSI-8',
      fights: [],
      errors: ['PLAYWRIGHT_TIMEOUT: waiting for combat result'],
      character_type: 'persistent' as const,
    }
  }

  describe('isEmptyRun', () => {
    it('détecte un run 0 combat / 0 erreur comme vide (#1186 run 872 no_start)', () => {
      expect(isEmptyRunLocal(makeEmptyRun('no-start'))).toBe(true)
    })

    it('ne classe ni un run avec combats ni un run 0 combat avec erreurs comme vides', () => {
      expect(isEmptyRunLocal(makeFightRun('r'))).toBe(false)
      expect(isEmptyRunLocal(makeErrorRunLocal('r'))).toBe(false)
    })

    it('accepte un run sans tableau fights du tout (undefined)', () => {
      const r: RunRecord = { date: '2026-10-17', run: 'r', character: 'C', fights: undefined as unknown as [], errors: [] }
      expect(isEmptyRunLocal(r)).toBe(true)
    })
  })

  describe('computeDataFreshness (empty-aware)', () => {
    it('ne traite plus un run vide comme valide : last_valid_run_at vise le dernier run avec combats', () => {
      const runs: RunRecord[] = [
        ...Array.from({ length: 6 }, (_, i) => makeEmptyRun(`empty-${i}`)),
        makeFightRun('f1'),
        makeEmptyRun('tail-empty'),
      ]
      const freshness = computeDataFreshnessWithEmpty(runs)
      expect(freshness.last_valid_run_at).toBe('2026-10-17T14:40:40.472Z-f1')
      expect(freshness.trailing_error_runs).toBe(0)
      expect(freshness.trailing_empty_runs).toBe(1)
      expect(freshness.stale).toBe(false)
    })

    it('marque stale quand le segment chargé d erreurs est suivi d empties (somme >= 10)', () => {
      const runs: RunRecord[] = [
        makeFightRun('f1'),
        ...Array.from({ length: 4 }, (_, i) => makeErrorRunLocal(`err-${i}`)),
        ...Array.from({ length: 6 }, (_, i) => makeEmptyRun(`empty-${i}`)),
      ]
      const freshness = computeDataFreshnessWithEmpty(runs)
      expect(freshness.trailing_error_runs).toBe(4)
      expect(freshness.trailing_empty_runs).toBe(6)
      expect(freshness.stale).toBe(true)
      expect(freshness.last_valid_run_at).toBe('2026-10-17T14:40:40.472Z-f1')
    })

    it('compte errors et empties en zigzag sans les mélanger', () => {
      const runs: RunRecord[] = [
        makeFightRun('f1'),
        makeEmptyRun('e1'),
        makeErrorRunLocal('x1'),
        makeEmptyRun('e2'),
        makeEmptyRun('e3'),
      ]
      const freshness = computeDataFreshnessWithEmpty(runs)
      expect(freshness.trailing_error_runs).toBe(1)
      expect(freshness.trailing_empty_runs).toBe(3)
      expect(freshness.stale).toBe(false)
      expect(freshness.last_valid_run_at).toBe('2026-10-17T14:40:40.472Z-f1')
    })

    it('retourne last_valid_run_at null quand tous les runs sont vides ou en erreur', () => {
      const runs: RunRecord[] = [
        makeErrorRunLocal('x'),
        ...Array.from({ length: 9 }, (_, i) => makeEmptyRun(`empty-${i}`)),
      ]
      const freshness = computeDataFreshnessWithEmpty(runs)
      expect(freshness.last_valid_run_at).toBeNull()
      expect(freshness.trailing_empty_runs).toBe(9)
      expect(freshness.trailing_error_runs).toBe(1)
      expect(freshness.stale).toBe(true)
    })

    it('reste non-stale quand seulement 9 runs de queue sont invalides', () => {
      const runs: RunRecord[] = [
        makeFightRun('f1'),
        makeFightRun('f2'),
        ...Array.from({ length: 8 }, (_, i) => makeEmptyRun(`empty-${i}`)),
        makeErrorRunLocal('x'),
      ]
      const freshness = computeDataFreshnessWithEmpty(runs)
      expect(freshness.trailing_error_runs).toBe(1)
      expect(freshness.trailing_empty_runs).toBe(8)
      expect(freshness.stale).toBe(false)
    })
  })

  describe('recent_fight_coverage', () => {
    it('cumule les combats sur la fenêtre de 30 runs (1 run à 5 combats → 5)', () => {
      const runs: RunRecord[] = [
        ...Array.from({ length: 25 }, (_, i) => makeEmptyRun(`empty-${i}`)),
        makeFightRun('f1', 5),
        ...Array.from({ length: 4 }, (_, i) => makeEmptyRun(`tail-${i}`)),
      ]
      expect(computeRecentFightCoverage(runs)).toBe(5)
    })

    it('retourne 0 quand tous les runs récents sont vides', () => {
      const runs: RunRecord[] = Array.from({ length: 8 }, (_, i) => makeEmptyRun(`empty-${i}`))
      expect(computeRecentFightCoverage(runs)).toBe(0)
    })

    it('couvre toute la série quand il y a moins de 30 runs', () => {
      const runs: RunRecord[] = [makeFightRun('f1', 3)]
      expect(computeRecentFightCoverage(runs)).toBe(3)
    })
  })

  describe('alerte window starved', () => {
    it('pousse l alerte quand la couverture réelle est insuffisante (5 combats / 30 runs)', () => {
      const runs: RunRecord[] = [
        ...Array.from({ length: 29 }, (_, i) => makeEmptyRun(`empty-${i}`)),
        makeFightRun('f1', 5),
      ]
      const issues = starveIssues(runs)
      expect(issues).toHaveLength(1)
      expect(issues[0]).toContain('QA window starved: only 5 fights over last 30 runs — balance signals unreliable')
    })

    it('ne déclenche pas l alerte sur une fenêtre couverte', () => {
      const runs: RunRecord[] = Array.from({ length: 12 }, (_, i) => makeFightRun(`r${i}`, 5))
      expect(starveIssues(runs)).toHaveLength(0)
    })

    it('utilise la taille récente quand la série est plus courte que la fenêtre', () => {
      const runs: RunRecord[] = [
        ...Array.from({ length: 4 }, (_, i) => makeEmptyRun(`empty-${i}`)),
        makeFightRun('f1', 2),
      ]
      const issues = starveIssues(runs)
      expect(issues[0]).toContain('over last 5 runs')
    })
  })

  describe('categorisation empty_runs separée de successful_runs', () => {
    function categorize(runs: RunRecord[]): { successful: number; halfway: number; error: number; empty: number } {
      const valid = runs.filter(r => r.fights && r.fights.length > 0)
      const error = runs.filter(isErrorRun)
      const empty = runs.filter(isEmptyRunLocal)
      const halfway = valid.filter(r => r.errors.length > 0)
      const successful = valid.filter(r => r.errors.length === 0)
      return { successful: successful.length, halfway: halfway.length, error: error.length, empty: empty.length }
    }

    it('compte les runs vides à part : successful + halfway + error + empty == total', () => {
      const runs: RunRecord[] = [
        makeFightRun('ok1'),
        makeFightRun('ok2'),
        { ...makeFightRun('half', 2), errors: ['mid-run failure'] },
        makeErrorRunLocal('err'),
        makeEmptyRun('empty'),
      ]
      const counts = categorize(runs)
      expect(counts.successful).toBe(2)
      expect(counts.halfway).toBe(1)
      expect(counts.error).toBe(1)
      expect(counts.empty).toBe(1)
      expect(counts.successful + counts.halfway + counts.error + counts.empty).toBe(runs.length)
    })

    it('un run 0 combat / 0 erreur n est plus ni successful ni error (catégorie dédiée)', () => {
      const counts = categorize([makeEmptyRun('only')])
      expect(counts.empty).toBe(1)
      expect(counts.successful).toBe(0)
      expect(counts.error).toBe(0)
    })
  })

  describe('analyze-qa-stats.ts source contract (#1186)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    it('expose isEmptyRun et la fraicheur combinée errors + empty', () => {
      expect(source).toContain('function isEmptyRun(')
      expect(source).toContain('trailing_empty_runs')
      expect(source).toContain('!isErrorRun(r) && !isEmptyRun(r)')
      expect(source).toContain('trailing_error_runs + trailing_empty_runs >= FRESHNESS_STALE_RUNS')
    })

    it('expose la couverture récente et l alerte de précision (#1329)', () => {
      expect(source).toContain('recent_fight_coverage')
      expect(source).toContain('QA window imprecise')
      expect(source).toContain('MIN_RECENT_FIGHTS')
    })

    it('sépare empty_runs de successful_runs dans le rapport et le CLI', () => {
      expect(source).toContain('empty_runs: emptyRuns.length')
      expect(source).toContain('${report.empty_runs} empty')
      expect(source).toContain('trailing empty run(s)')
    })
  })
})

describe('QA Combat Yield & Win-Rate Precision (#1329, #1433)', () => {
  const WINDOW = 30
  const FIGHT_WINDOW = 150
  const CI_ALERT_PTS = 10

  interface CombatYield {
    runs: number
    attempted: number
    executed: number
    skipped: number
    yield_rate: number
    fights_per_run: number
    skip_reasons: Record<string, number>
  }

  function computeCombatYield(runs: RunRecord[]): CombatYield {
    const executed = runs.reduce((s, r) => s + (r.fights?.length ?? 0), 0)
    const skip_reasons: Record<string, number> = {}
    let skipped = 0
    for (const r of runs) {
      if (!r.skipped_summary) continue
      for (const [reason, count] of Object.entries(r.skipped_summary)) {
        if (typeof count !== 'number' || count <= 0) continue
        skip_reasons[reason] = (skip_reasons[reason] ?? 0) + count
        skipped += count
      }
    }
    const attempted = executed + skipped
    return {
      runs: runs.length,
      attempted,
      executed,
      skipped,
      yield_rate: attempted > 0 ? Math.round((executed / attempted) * 1000) / 1000 : 1,
      fights_per_run: runs.length > 0 ? Math.round((executed / runs.length) * 100) / 100 : 0,
      skip_reasons,
    }
  }

  function selectRecentFightsByCountLocal(runs: RunRecord[], fightCount: number): FightRecord[] {
    if (fightCount <= 0) return []
    const selected: FightRecord[] = []
    for (let i = runs.length - 1; i >= 0 && selected.length < fightCount; i--) {
      const fights = (runs[i].fights ?? []).filter(f => typeof f.result === 'string' && f.result.length > 0)
      for (let j = fights.length - 1; j >= 0 && selected.length < fightCount; j--) {
        selected.push(fights[j])
      }
    }
    return selected.reverse()
  }

  function computeWinRateCi95Local(fights: FightRecord[]): number | null {
    const n = fights.filter(f => typeof f.result === 'string' && f.result.length > 0).length
    if (n === 0) return null
    return Math.round(196 * Math.sqrt(0.25 / n))
  }

  function precisionIssues(runs: RunRecord[]): string[] {
    const issues: string[] = []
    const recent = runs.slice(-WINDOW)
    const yieldStats = computeCombatYield(recent)
    const resultFights = selectRecentFightsByCountLocal(runs, FIGHT_WINDOW)
    const ci = computeWinRateCi95Local(resultFights)
    if (ci !== null && ci > CI_ALERT_PTS) {
      issues.push(`QA window imprecise: ${resultFights.length} fights in last ${FIGHT_WINDOW}-fight window (${recent.length} recent runs, 95% CI ±${ci} pts) — balance signals unreliable`)
    }
    if (yieldStats.yield_rate < 0.75) {
      const dominant = Object.entries(yieldStats.skip_reasons).sort((a, b) => b[1] - a[1])[0]
      const reason = dominant ? dominant[0] : 'unknown'
      issues.push(`QA combat yield ${Math.round(yieldStats.yield_rate * 100)}%: ${yieldStats.skipped}/${yieldStats.attempted} attempts skipped (${reason}) — daily quota exhausted before the run`)
    }
    return issues
  }

  function makeRun(id: string, fights: number, skipped?: Record<string, number>): RunRecord {
    return {
      date: `2026-10-27T12:00:00.000Z-${id}`,
      run: id,
      character: 'QA-PERSI-9',
      fights: Array.from({ length: fights }, () => ({
        result: 'victory' as const,
        xp: 100,
        fight_duration_ms: 5000,
        fight_type: 'pvp' as const,
      })),
      skipped_summary: skipped,
      errors: [],
      character_type: 'persistent',
    }
  }

  it('30 runs / 15 combats / 15 no_energy → yield 0.5, CI 25 et 2 issues', () => {
    const runs: RunRecord[] = [
      ...Array.from({ length: 15 }, (_, i) => makeRun(`fight-${i}`, 1)),
      ...Array.from({ length: 15 }, (_, i) => makeRun(`skip-${i}`, 0, { no_energy: 1 })),
    ]
    const yieldStats = computeCombatYield(runs)
    expect(yieldStats.executed).toBe(15)
    expect(yieldStats.attempted).toBe(30)
    expect(yieldStats.skipped).toBe(15)
    expect(yieldStats.yield_rate).toBe(0.5)
    expect(yieldStats.fights_per_run).toBe(0.5)
    expect(yieldStats.skip_reasons).toEqual({ no_energy: 15 })
    expect(computeWinRateCi95Local(runs.flatMap(r => r.fights))).toBe(25)

    const issues = precisionIssues(runs)
    expect(issues).toHaveLength(2)
    expect(issues[0]).toBe('QA window imprecise: 15 fights in last 150-fight window (30 recent runs, 95% CI ±25 pts) — balance signals unreliable')
    expect(issues[1]).toBe('QA combat yield 50%: 15/30 attempts skipped (no_energy) — daily quota exhausted before the run')
  })

  it('fenêtre brute avec runs à 0 combat → yield < 1 et alerte CI sur la fenêtre combat (#1417, #1433)', () => {
    const runs: RunRecord[] = [
      ...Array.from({ length: 22 }, (_, i) => makeRun(`fight-${i}`, 1)),
      ...Array.from({ length: 5 }, (_, i) => makeRun(`blocked-${i}`, 0, { not_attackable: 1 })),
      ...Array.from({ length: 3 }, (_, i) => makeRun(`empty-${i}`, 0, { no_energy: 1 })),
    ]
    const yieldStats = computeCombatYield(runs)
    expect(yieldStats.runs).toBe(30)
    expect(yieldStats.executed).toBe(22)
    expect(yieldStats.skipped).toBe(8)
    expect(yieldStats.attempted).toBe(30)
    expect(yieldStats.yield_rate).toBe(0.733)
    expect(yieldStats.fights_per_run).toBe(0.73)
    expect(yieldStats.skip_reasons).toEqual({ not_attackable: 5, no_energy: 3 })

    const issues = precisionIssues(runs)
    expect(issues).toHaveLength(2)
    expect(issues[0]).toBe('QA window imprecise: 22 fights in last 150-fight window (30 recent runs, 95% CI ±21 pts) — balance signals unreliable')
    expect(issues[1]).toBe('QA combat yield 73%: 8/30 attempts skipped (not_attackable) — daily quota exhausted before the run')

    const filtered = runs.filter(r => (r.fights?.length ?? 0) > 0)
    expect(computeCombatYield(filtered).yield_rate).toBe(1)
    expect(yieldStats.yield_rate).toBeLessThan(1)
  })

  it('150 combats sans skip → CI 8 et aucune alerte précision (#1433)', () => {
    const runs: RunRecord[] = Array.from({ length: 30 }, (_, i) => makeRun(`r${i}`, 5))
    const fights = selectRecentFightsByCountLocal(runs, FIGHT_WINDOW)
    expect(fights).toHaveLength(150)
    expect(computeWinRateCi95Local(fights)).toBe(8)
    expect(computeCombatYield(runs.slice(-WINDOW)).yield_rate).toBe(1)
    expect(precisionIssues(runs)).toHaveLength(0)
  })

  it('skipped_summary absent → attempted === executed, yield 1, pas de crash', () => {
    const runs: RunRecord[] = Array.from({ length: 5 }, (_, i) => makeRun(`r${i}`, 2))
    const yieldStats = computeCombatYield(runs)
    expect(yieldStats.executed).toBe(10)
    expect(yieldStats.attempted).toBe(10)
    expect(yieldStats.skipped).toBe(0)
    expect(yieldStats.yield_rate).toBe(1)
    expect(yieldStats.skip_reasons).toEqual({})
  })

  it('fights sans result → n = 0 → CI null sans division par zéro', () => {
    const fightsWithoutResult = [
      { xp: 100, fight_duration_ms: 5000 },
      { xp: 25, fight_duration_ms: 3000 },
    ] as unknown as FightRecord[]
    expect(computeWinRateCi95Local(fightsWithoutResult)).toBeNull()
    expect(computeWinRateCi95Local([])).toBeNull()
  })

  it('expose combat_yield, skipped_summary et win_rate_ci95 dans l analyseur', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('combat_yield')
    expect(source).toContain('skipped_summary?: Record<string, number>')
    expect(source).toContain('win_rate_ci95')
    expect(source).toContain('win_rate_ci95_runs')
    expect(source).toContain('RECENT_WINDOW_FIGHTS')
    expect(source).toContain('WIN_RATE_CI_ALERT_PTS')
    expect(source).toContain('QA window imprecise')
    expect(source).toContain('QA combat yield')
  })

  it('calcule yield, couverture et CI sur les fenêtres attendues (#1417, #1433)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('const recentRawRuns = stats.slice(-RECENT_WINDOW_RUNS)')
    expect(source).toContain('const recent_fight_coverage = recentRawRuns.reduce(')
    expect(source).toContain('const combat_yield = computeCombatYield(recentRawRuns)')
    expect(source).toContain('const recentResultFightsRuns = recentRawRuns')
    expect(source).toContain('selectRecentFightsByCount(stats, RECENT_WINDOW_FIGHTS)')
    expect(source).toContain('WIN_RATE_CI_ALERT_PTS')
    expect(source).not.toContain('const combat_yield = computeCombatYield(recentRuns)')
    expect(source).not.toContain('const recent_fight_coverage = recentRuns.reduce(')
  })

  it('expose les constantes de fenêtre combat et seuil CI (#1433)', () => {
    expect(RECENT_WINDOW_FIGHTS).toBe(150)
    expect(WIN_RATE_CI_ALERT_PTS).toBe(10)
  })

  it('selectRecentFightsByCount prend les N derniers combats et ignore les fights sans result (#1433)', () => {
    const runs: RunRecord[] = [
      { date: '1', run: 'r1', character: 'C', fights: [
        { result: 'victory', xp: 1, fight_duration_ms: 1, fight_type: 'pvp' },
        { result: 'defeat', xp: 1, fight_duration_ms: 1, fight_type: 'pvp' },
      ], errors: [] },
      { date: '2', run: 'r2', character: 'C', fights: [
        { result: 'draw', xp: 1, fight_duration_ms: 1, fight_type: 'pvp' },
        { xp: 1, fight_duration_ms: 1, fight_type: 'pvp' } as unknown as FightRecord,
        { result: 'victory', xp: 1, fight_duration_ms: 1, fight_type: 'pvp' },
      ], errors: [] },
    ]
    const scriptRuns = runs as unknown as Parameters<typeof selectRecentFightsByCount>[0]
    expect(selectRecentFightsByCount(scriptRuns, 0)).toEqual([])
    const selected = selectRecentFightsByCount(scriptRuns, 2)
    expect(selected).toHaveLength(2)
    expect(selected.map(f => f.result)).toEqual(['draw', 'victory'])
  })

  it('computeWinRateCi95 exporté: n < seuil implicite pas d alerte, n >= seuil alerte, fenêtre vide null (#1433)', () => {
    const makeFights = (n: number): FightRecord[] => Array.from({ length: n }, () => ({
      result: 'victory' as const,
      xp: 100,
      fight_duration_ms: 1000,
      fight_type: 'pvp' as const,
    }))
    expect(computeWinRateCi95([])).toBeNull()
    expect(computeWinRateCi95(makeFights(150))).toBe(8)
    expect((computeWinRateCi95(makeFights(150)) ?? 0) > WIN_RATE_CI_ALERT_PTS).toBe(false)
    expect(computeWinRateCi95(makeFights(96))).toBe(10)
    expect((computeWinRateCi95(makeFights(96)) ?? 0) > WIN_RATE_CI_ALERT_PTS).toBe(false)
    expect(computeWinRateCi95(makeFights(95))).toBe(10)
    expect((computeWinRateCi95(makeFights(87)) ?? 0) > WIN_RATE_CI_ALERT_PTS).toBe(true)
  })

  it('analyze expose win_rate_ci95 sur 150 combats et win_rate_ci95_runs sur 30 runs (#1433)', () => {
    const runs = Array.from({ length: 30 }, (_, i) => ({
      date: `2026-01-01T00:00:${String(i).padStart(2, '0')}Z`,
      run: `r${i}`,
      character: 'QA-PERSI-1',
      character_type: 'persistent' as const,
      initial_level: 10,
      initial_max_hp: 100,
      final_max_hp: 100,
      final_stats: { level: 10, xp: 0, wins: 1, losses: 0 },
      fights: [{ result: 'victory' as const, xp: 100, fight_duration_ms: 1000, fight_type: 'pvp' as const }],
      errors: [] as string[],
    }))
    const report = analyze(runs as unknown as Parameters<typeof analyze>[0])
    expect(report.win_rate_ci95_runs).toBe(18)
    expect(report.win_rate_ci95).toBe(18)
    expect(report.issues.some(i => i.includes('QA window imprecise'))).toBe(true)
  })

  it('analyze n alerte pas quand la fenêtre combat atteint 150 combats (#1433)', () => {
    const runs = Array.from({ length: 30 }, (_, i) => ({
      date: `2026-01-01T00:00:${String(i).padStart(2, '0')}Z`,
      run: `r${i}`,
      character: 'QA-PERSI-1',
      character_type: 'persistent' as const,
      initial_level: 10,
      initial_max_hp: 100,
      final_max_hp: 100,
      final_stats: { level: 10, xp: 0, wins: 5, losses: 0 },
      fights: Array.from({ length: 5 }, () => ({ result: 'victory' as const, xp: 100, fight_duration_ms: 1000, fight_type: 'pvp' as const })),
      errors: [] as string[],
    }))
    const report = analyze(runs as unknown as Parameters<typeof analyze>[0])
    expect(report.win_rate_ci95_runs).toBe(8)
    expect(report.win_rate_ci95).toBe(8)
    expect(report.issues.some(i => i.includes('QA window imprecise'))).toBe(false)
  })
})

describe('QA Bot Combat Overlay Intercept Contract (#864)', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  it('waits for .combat-overlay hidden before Inventory click after fights', () => {
    expect(qaBotSource).toContain("waitForSelector('.combat-overlay'")
    expect(qaBotSource).toContain("state: 'hidden'")
    const waitIdx = qaBotSource.indexOf("waitForSelector('.combat-overlay'")
    expect(waitIdx).toBeGreaterThan(-1)
    const inventoryIdx = qaBotSource.indexOf('button[aria-label="Inventory"]', waitIdx)
    expect(inventoryIdx).toBeGreaterThan(waitIdx)
    const hiddenSnippet = qaBotSource.slice(waitIdx, waitIdx + 200)
    expect(hiddenSnippet).toContain("state: 'hidden'")
    expect(qaBotSource).toContain("document.querySelector('.combat-overlay')")
  })

  it('overlay branch captures screenshot with -overlay-blocked suffix and marks skipped_inventory without pushing to errors', () => {
    expect(qaBotSource).toContain('-overlay-blocked')
    expect(qaBotSource).toContain('skipped_inventory')
    expect(qaBotSource).toMatch(/skipped_inventory.*overlay/)
    const runFn = extractAsyncFunction(qaBotSource, 'run')
    expect(runFn).not.toBeNull()
    if (runFn) {
      const overlayIdx = runFn.indexOf("waitForSelector('.combat-overlay'")
      expect(overlayIdx).toBeGreaterThan(-1)
      const block = runFn.slice(overlayIdx, overlayIdx + 2000)
      expect(block).toContain('-overlay-blocked')
      expect(block).toContain('skipped_inventory')
      expect(block).not.toContain('errors.push')
    }
  })

  it('run() initializes skipped_inventory and handles overlay as SKIP not error (4 fights valid → no errors)', () => {
    expect(qaBotSource).toContain('skipped_inventory')
    const runFn = extractAsyncFunction(qaBotSource, 'run')
    expect(runFn).not.toBeNull()
    if (runFn) {
      expect(runFn).toContain("waitForSelector('.combat-overlay'")
      expect(runFn).toContain('skipped_inventory')
      const overlaySection = runFn.slice(runFn.indexOf("waitForSelector('.combat-overlay'"))
      const snippet = overlaySection.slice(0, 1500)
      expect(snippet).not.toContain('errors.push')
    }
    const mockRun = { fights: [{ result: 'victory', xp: 250, fight_duration_ms: 3000 } as const, { result: 'victory', xp: 300, fight_duration_ms: 3200 } as const, { result: 'defeat', xp: 50, fight_duration_ms: 2800 } as const, { result: 'victory', xp: 170, fight_duration_ms: 3100 } as const], errors: [] as string[], skipped_inventory: 'overlay' as string }
    const isErrorRun = mockRun.errors.length > 0 && mockRun.fights.length === 0
    const isHalfwayRun = mockRun.fights.length > 0 && mockRun.errors.length > 0
    expect(isErrorRun).toBe(false)
    expect(isHalfwayRun).toBe(false)
    expect(mockRun.skipped_inventory).toBe('overlay')
    expect(mockRun.errors.length).toBe(0)
  })
})

describe('QA Bot No Opponents Skip Contract (#812)', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  function requireAsyncFunction(name: string): string {
    const fn = extractAsyncFunction(qaBotSource, name)
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
    return fn
  }

  it('detects "No opponents found" in runFightSequence and classifies it as SKIP not timeout', () => {
    expect(qaBotSource).toContain('No opponents found')
    const fn = requireAsyncFunction('runFightSequence')
    expect(fn).toContain('No opponents found')
    expect(fn).toContain("includes('No opponents found')")
  })

  it('runRecord initializes skipped_fights as an array', () => {
    expect(qaBotSource).toContain('skipped_fights: []')
    expect(qaBotSource).toMatch(/skipped_fights:\s*\[\]/)
  })

  it('runFightSequence pushes exhausted and no_opponents into skipped_fights', () => {
    const fn = requireAsyncFunction('runFightSequence')
    expect(fn).toContain("reason: 'exhausted'")
    expect(fn).toContain("reason: 'no_opponents'")
    expect(fn).toContain('skipped_fights.push')
    expect(fn).toContain("skipped_fights.push({ index: i + 1, reason: 'exhausted' }")
    expect(fn).toContain("skipped_fights.push({ index: i + 1, reason: 'no_opponents' }")
  })

  it('no_opponents skip branch captures screenshot with -skip suffix and does NOT push to errors', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const noOppIdx = fn.indexOf("reason: 'no_opponents'")
    expect(noOppIdx).toBeGreaterThan(-1)
    const branchStart = fn.indexOf('if (isNoOpponents)')
    expect(branchStart).toBeGreaterThan(-1)
    const branchEnd = fn.indexOf('if (!resultDetected)', branchStart)
    expect(branchEnd).toBeGreaterThan(branchStart)
    const block = fn.slice(branchStart, branchEnd)
    expect(block).toContain('-skip.png')
    expect(block).toContain('No opponents found')
    expect(block).not.toContain('errors.push')
  })

  it('exhausted skip branch captures screenshot with -skip suffix and does NOT push to errors', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const exIdx = fn.indexOf("reason: 'exhausted'")
    expect(exIdx).toBeGreaterThan(-1)
    const block = fn.slice(exIdx, exIdx + 800)
    expect(block).toContain('-skip.png')
    expect(block).not.toContain('errors.push')
  })

  it('no_opponents skip closes the modal (OK/CLOSE or dismissModals) and continues without counting error', () => {
    const fn = requireAsyncFunction('runFightSequence')
    const branchStart = fn.indexOf('if (isNoOpponents)')
    expect(branchStart).toBeGreaterThan(-1)
    const branchEnd = fn.indexOf('if (!resultDetected)', branchStart)
    expect(branchEnd).toBeGreaterThan(branchStart)
    const block = fn.slice(branchStart, branchEnd)
    expect(block).toContain('dismissModals')
    expect(block).toContain('continue')
    expect(block).not.toContain('errors.push')
  })

  it('skipped_fights with exhaust/no_opponents do not inflate error rate (fights + skipped = total attempts)', () => {
    const mockRun = {
      fights: [
        { result: 'victory', xp: 100, fight_duration_ms: 3000 } as const,
        { result: 'victory', xp: 120, fight_duration_ms: 3100 } as const,
      ],
      skipped_fights: [
        { index: 3, reason: 'no_opponents' as const },
        { index: 4, reason: 'exhausted' as const },
      ],
      errors: [] as string[],
    }
    expect(mockRun.skipped_fights).toHaveLength(2)
    expect(mockRun.errors).toHaveLength(0)
    expect(mockRun.fights.length + mockRun.skipped_fights.length).toBe(4)
    const isErrorRun = mockRun.errors.length > 0 && mockRun.fights.length === 0
    expect(isErrorRun).toBe(false)
  })
})

describe('QA Stall Detector per fight_type (#1112)', () => {
  type StallFight = {
    result: 'victory' | 'defeat' | 'draw'
    xp: number | null
    fight_duration_ms: number
    fight_type?: 'pvp' | 'pve' | 'idle' | 'boss'
    monster_name?: string | null
  }

  function median(values: number[]): number {
    if (values.length === 0) return 0
    const sorted = [...values].sort((a, b) => a - b)
    const mid = Math.floor(sorted.length / 2)
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
  }

  function isBossFight(f: StallFight): boolean {
    return (
      f.fight_type === 'boss' ||
      (typeof f.monster_name === 'string' && f.monster_name.trim() === 'VOID TITAN')
    )
  }

  function stallSuggestionsByType(fights: StallFight[]): string[] {
    const suggestions: string[] = []
    const groups: Array<{ label: string; durations: number[]; minMs: number }> = [
      {
        label: 'pvp',
        durations: fights
          .filter(f => !isBossFight(f) && f.fight_type !== 'pve' && f.fight_type !== 'idle')
          .map(f => f.fight_duration_ms),
        minMs: 60000,
      },
      {
        label: 'pve',
        durations: fights
          .filter(f => f.fight_type === 'pve' && !isBossFight(f))
          .map(f => f.fight_duration_ms),
        minMs: 60000,
      },
      {
        label: 'idle',
        durations: fights
          .filter(f => f.fight_type === 'idle')
          .map(f => f.fight_duration_ms),
        minMs: 60000,
      },
      {
        label: 'boss',
        durations: fights.filter(isBossFight).map(f => f.fight_duration_ms),
        minMs: 120000,
      },
    ]
    for (const group of groups) {
      if (group.durations.length === 0) continue
      const groupMedian = median(group.durations)
      const groupMax = Math.max(...group.durations)
      if (groupMax > group.minMs && groupMax > groupMedian * 3) {
        suggestions.push(group.label)
      }
    }
    return suggestions
  }

  function pvpFight(duration: number): StallFight {
    return { result: 'victory', xp: 100, fight_duration_ms: duration, fight_type: 'pvp' }
  }

  function bossFight(duration: number): StallFight {
    return { result: 'defeat', xp: 100, fight_duration_ms: duration, fight_type: 'boss', monster_name: 'VOID TITAN' }
  }

  it('ne suggere rien quand seul un boss long (95s watchdog) depasse le max global', () => {
    const fights: StallFight[] = [
      ...Array.from({ length: 10 }, () => pvpFight(15000)),
      bossFight(94805),
    ]
    expect(stallSuggestionsByType(fights)).toEqual([])
  })

  it('suggere un stall pvp quand le max pvp depasse 3x sa mediane et 60s', () => {
    const fights: StallFight[] = [
      ...Array.from({ length: 10 }, () => pvpFight(15000)),
      pvpFight(95000),
    ]
    expect(stallSuggestionsByType(fights)).toEqual(['pvp'])
  })

  it('ignore un outlier sous 60s meme avec un ratio eleve', () => {
    const fights: StallFight[] = [
      ...Array.from({ length: 10 }, () => pvpFight(10000)),
      pvpFight(50000),
    ]
    expect(stallSuggestionsByType(fights)).toEqual([])
  })

  it('applique un seuil dedie de 120s aux boss fights longs par design', () => {
    const bossAtWatchdog = [
      ...Array.from({ length: 5 }, () => bossFight(30000)),
      bossFight(95000),
    ]
    expect(stallSuggestionsByType(bossAtWatchdog)).toEqual([])
    const bossStall = [
      ...Array.from({ length: 5 }, () => bossFight(30000)),
      bossFight(130000),
    ]
    expect(stallSuggestionsByType(bossStall)).toEqual(['boss'])
  })

  it('detecte un stall pve contre la mediane pve, pas la moyenne globale', () => {
    const fights: StallFight[] = [
      ...Array.from({ length: 10 }, () => pvpFight(15000)),
      ...Array.from({ length: 5 }, () => ({ result: 'victory', xp: 100, fight_duration_ms: 10000, fight_type: 'pve', monster_name: 'Goblin' }) as StallFight),
      { result: 'victory', xp: 100, fight_duration_ms: 70000, fight_type: 'pve', monster_name: 'Goblin' } as StallFight,
    ]
    expect(stallSuggestionsByType(fights)).toEqual(['pve'])
  })

  it('ignore les outliers antiques quand seule la fenetre recente est analysee', () => {
    const allTimeFights: StallFight[] = [
      ...Array.from({ length: 10 }, () => pvpFight(15000)),
      pvpFight(82613),
    ]
    expect(stallSuggestionsByType(allTimeFights)).toEqual(['pvp'])
    const recentFights: StallFight[] = [
      ...Array.from({ length: 10 }, () => pvpFight(10201)),
      pvpFight(23520),
    ]
    expect(stallSuggestionsByType(recentFights)).toEqual([])
  })

  describe('analyze-qa-stats.ts source contract (#1112)', () => {
    it('calcule le stall-check par fight_type contre la mediane du type', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('stallGroups')
      expect(source).toContain('groupMedian')
      expect(source).toContain('BOSS_STALL_MIN_MS')
      expect(source).toContain('120000')
    })

    it('exclut les boss fights du check global et supprime le faux positif moyenne-globale', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('nonBossFights')
      expect(source).not.toContain('maxDuration > avgDuration * 3')
    })

    it('analyse la fenetre recente pour que les eres pre-fix ne declenchent plus le stall', () => {
      const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
      expect(source).toContain('recentRuns.flatMap')
      expect(source).toContain('recentFights')
    })
  })
})

describe('QA Bot Fight Mode & Start Guards (#1178)', () => {
  describe('isAttackableArenaStatus', () => {
    it('rejette l\'arène dont le boss est verrouillé (isPveLocked) — on ne doit jamais armer un combat', () => {
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: false,
        fightButtonLabel: 'LOCKED LVL 30',
        isPveLocked: true,
        bossLockedLevel: 30,
      })).toBe(false)
    })

    it('accepte un CTA FIGHT! normal, visible et actif', () => {
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: true,
        fightButtonLabel: 'FIGHT!',
        isPveLocked: false,
      })).toBe(true)
    })

    it('accepte un CTA ATTACK BOSS (boss déverrouillé en PvE)', () => {
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: true,
        fightButtonLabel: 'ATTACK BOSS',
        isPveLocked: false,
      })).toBe(true)
    })

    it('rejette les états non-attaquables (null, absent, disabled, resting, searching, resolving, auto/offline)', () => {
      expect(isAttackableArenaStatus(null)).toBe(false)
      expect(isAttackableArenaStatus(undefined)).toBe(false)
      expect(isAttackableArenaStatus({
        fightButtonVisible: false,
        fightButtonEnabled: true,
        fightButtonLabel: 'FIGHT!',
        isPveLocked: false,
      })).toBe(false)
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: false,
        fightButtonLabel: 'FIGHT!',
        isPveLocked: false,
      })).toBe(false)
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: true,
        fightButtonLabel: 'REST NOW',
        isPveLocked: false,
      })).toBe(false)
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: true,
        fightButtonLabel: 'SEARCHING...',
        isPveLocked: false,
        isSearching: true,
      })).toBe(false)
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: true,
        fightButtonLabel: 'RESOLVING...',
        isPveLocked: false,
        isResolving: true,
      })).toBe(false)
      expect(isAttackableArenaStatus({
        fightButtonVisible: true,
        fightButtonEnabled: true,
        fightButtonLabel: 'AUTO MODE',
        isPveLocked: false,
      })).toBe(false)
    })
  })

  describe('shouldFallbackToPvpAfterPveCta', () => {
    it('renvoie true pour un CTA PvE visible mais désactivé et non verrouillé', () => {
      expect(shouldFallbackToPvpAfterPveCta({
        isPve: true,
        arenaStatus: {
          fightButtonLabel: 'ATTACK MONSTERS',
          fightButtonVisible: true,
          fightButtonEnabled: false,
          fightsAvailable: 6,
          isResting: false,
          isSearching: false,
          isPveLocked: false,
        },
      })).toBe(true)
    })

    it('renvoie false quand isPve est false', () => {
      expect(shouldFallbackToPvpAfterPveCta({
        isPve: false,
        arenaStatus: {
          fightButtonLabel: 'ATTACK MONSTERS',
          fightButtonVisible: true,
          fightButtonEnabled: false,
          isPveLocked: false,
        },
      })).toBe(false)
    })

    it('renvoie false quand isPveLocked est true', () => {
      expect(shouldFallbackToPvpAfterPveCta({
        isPve: true,
        arenaStatus: {
          fightButtonLabel: 'LOCKED LVL 30',
          fightButtonVisible: true,
          fightButtonEnabled: false,
          isPveLocked: true,
        },
      })).toBe(false)
    })

    it('renvoie false pour un CTA attaquable', () => {
      expect(shouldFallbackToPvpAfterPveCta({
        isPve: true,
        arenaStatus: {
          fightButtonLabel: 'FIGHT!',
          fightButtonVisible: true,
          fightButtonEnabled: true,
          isPveLocked: false,
        },
      })).toBe(false)
    })
  })

  describe('didFightStart', () => {
    it('détecte que la vue de combat a remplacé le CTA de l\'arène', () => {
      expect(didFightStart({ fightButtonVisible: false, fightButtonLabel: '', bodyText: '' })).toBe(true)
    })

    it('détecte un résultat déjà affiché ou une résolution en cours', () => {
      expect(didFightStart({ fightButtonVisible: true, fightButtonLabel: 'FIGHT!', bodyText: 'VICTORY' })).toBe(true)
      expect(didFightStart({ fightButtonVisible: true, fightButtonLabel: 'FIGHT!', bodyText: 'DEFEAT' })).toBe(true)
      expect(didFightStart({ fightButtonVisible: true, fightButtonLabel: 'FIGHT!', bodyText: 'No opponents found' })).toBe(true)
      expect(didFightStart({ fightButtonVisible: true, fightButtonLabel: 'RESOLVING...', bodyText: '' })).toBe(true)
    })

    it('renvoie false quand le CTA est inchangé (clic sans démarrage, #1178)', () => {
      expect(didFightStart({ fightButtonVisible: true, fightButtonLabel: 'LOCKED LVL 30', bodyText: '' })).toBe(false)
      expect(didFightStart({ fightButtonVisible: true, fightButtonEnabled: true, fightButtonLabel: 'FIGHT!', bodyText: '' })).toBe(false)
      expect(didFightStart(null)).toBe(false)
      expect(didFightStart(undefined)).toBe(false)
    })

    it('detecte un label RESOLVING présent dans le body même avec un label absent (defaut)', () => {
      expect(didFightStart({ fightButtonVisible: true, fightButtonLabel: '', bodyText: 'RESOLVING' })).toBe(true)
    })
  })

  describe('decideFightTypeForIndex', () => {
    it('force PvP pour un index marqué verrouillé, même si pveOnly ou ratio dit PvE (#1178 anti-oscillation)', () => {
      const forced = decideFightTypeForIndex({
        forcedPvp: true,
        pvpSinceLastPve: 0,
        pveRatio: 0.33,
        pveOnly: false,
        characterLevel: 5,
        pvpUnlockLevel: 0,
      })
      expect(forced.type).toBe('pvp')
      expect(forced.pvpSinceLastPve).toBe(1)

      const forcedDespitePveOnly = decideFightTypeForIndex({
        forcedPvp: true,
        pvpSinceLastPve: 2,
        pveRatio: 0.33,
        pveOnly: true,
        characterLevel: 5,
        pvpUnlockLevel: 0,
      })
      expect(forcedDespitePveOnly.type).toBe('pvp')
      expect(forcedDespitePveOnly.pvpSinceLastPve).toBe(3)
    })

    it('délègue à determineNextFightType quand l\'index n\'est pas forcé', () => {
      expect(decideFightTypeForIndex({
        forcedPvp: false,
        pvpSinceLastPve: 0,
        pveRatio: 0,
        pveOnly: false,
        characterLevel: 5,
        pvpUnlockLevel: 0,
      }).type).toBe('pvp')

      expect(decideFightTypeForIndex({
        forcedPvp: false,
        pvpSinceLastPve: 0,
        pveRatio: 0.33,
        pveOnly: true,
        characterLevel: 5,
        pvpUnlockLevel: 0,
      }).type).toBe('pve')
    })

    it('garde le comportement déterministe de la planification standard', () => {
      expect(decideFightTypeForIndex({
        forcedPvp: false,
        pvpSinceLastPve: 99,
        pveRatio: 0.33,
        pveOnly: false,
        characterLevel: null,
        pvpUnlockLevel: 1,
      }).type).toBe('pve')
    })
  })

  it('expose un budget de test de démarrage borné (fail fast, plus de 90s x 3)', () => {
    expect(FIGHT_START_GRACE_MS).toBe(3000)
  })

  describe('runFightSequence source contract (#1178)', () => {
    const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

    function extractAsyncFunction(source: string, name: string): string | null {
      const start = source.indexOf(`async function ${name}(`)
      if (start === -1) return null
      const bodyStart = source.indexOf('{', start)
      let depth = 0
      for (let i = bodyStart; i < source.length; i++) {
        if (source[i] === '{') depth++
        else if (source[i] === '}') {
          depth--
          if (depth === 0) return source.slice(start, i + 1)
        }
      }
      return null
    }

    function requireAsyncFunction(name: string): string {
      const fn = extractAsyncFunction(qaBotSource, name)
      expect(fn).not.toBeNull()
      if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
      return fn
    }

    it('ne peut pas armer un combat quand isPveLocked est vrai (garde anti-armement avant le clic)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const guardIdx = fn.indexOf('!isAttackableArenaStatus(arenaStatus)')
      expect(guardIdx).toBeGreaterThan(-1)
      const clickIdx = fn.indexOf('fightBtn.click(', guardIdx)
      expect(clickIdx).toBeGreaterThan(guardIdx)
    })

    it('relit l\'arène après la bascule PvP et abandonne l\'index si le verrou persiste (#1178)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const lockIdx = fn.indexOf('isPveLocked')
      expect(lockIdx).toBeGreaterThan(-1)
      const toggleIdx = fn.indexOf('togglePveMode(page, false)', lockIdx)
      expect(toggleIdx).toBeGreaterThan(lockIdx)
    })

    it('bascule en PvP quand un CTA PvE visible est non attaquable au lieu de brûler le run (#1418)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const guardIdx = fn.indexOf('!isAttackableArenaStatus(arenaStatus)')
      expect(guardIdx).toBeGreaterThan(-1)
      const helperIdx = fn.indexOf('shouldFallbackToPvpAfterPveCta(', guardIdx)
      expect(helperIdx).toBeGreaterThan(guardIdx)
      const breakIdx = fn.indexOf('break', helperIdx)
      expect(fn.slice(helperIdx, breakIdx)).toContain('forcedPvpIndexes.add(i)')
      expect(fn.slice(helperIdx, breakIdx)).toContain('i--')
      expect(fn.slice(helperIdx, breakIdx)).toContain('continue')
    })

    it('marque la décision PvP pour l\'index verrouillé au lieu de re-décider en PvE (fin de l\'oscillation PVP→PVE→PVP)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      expect(fn).toContain('forcedPvpIndexes')
      expect(fn).toContain('forcedPvpIndexes.add(i)')
      expect(fn).toContain('forcedPvpIndexes.has(i)')
    })

    it('bascule en PvP au plus une fois par index verrouillé', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const guardIdx = fn.indexOf('forcedPvpIndexes.has(i)')
      const fallbackIdx = fn.indexOf('forcedPvpIndexes.add(i)')
      expect(guardIdx).toBeGreaterThan(-1)
      expect(fallbackIdx).toBeGreaterThan(-1)
      expect(guardIdx).toBeLessThan(fallbackIdx)
    })

    it('enregistre skipped_fights reason pve_locked sans erreur timeout waiting for result', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const skipIdx = fn.indexOf("reason: 'pve_locked'")
      expect(skipIdx).toBeGreaterThan(-1)
      const block = fn.slice(fn.indexOf("reason: 'pve_locked'"), fn.indexOf("reason: 'pve_locked'") + 700)
      expect(block).not.toContain('errors.push')
      expect(block).toContain('pve-locked.png')
    })

    it('plafonne l\'attente post-clic via didFightStart + FIGHT_START_GRACE_MS avant le long polling', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const graceIdx = fn.indexOf('didFightStart(')
      expect(graceIdx).toBeGreaterThan(-1)
      expect(fn).toContain('FIGHT_START_GRACE_MS')
    })

    it('saute un démarrage avorté en no_start sans erreur timeout et sans errors.push', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const branchStart = fn.indexOf('if (!fightStarted)')
      expect(branchStart).toBeGreaterThan(-1)
      const skipIdx = fn.indexOf("reason: 'no_start'", branchStart)
      expect(skipIdx).toBeGreaterThan(branchStart)
      const branchEnd = fn.indexOf('if (isNoOpponents)', branchStart)
      expect(branchEnd).toBeGreaterThan(skipIdx)
      const block = fn.slice(branchStart, branchEnd)
      expect(block).not.toContain('errors.push')
      expect(block).toContain('no-start.png')
    })

    it('préserve le contrat existant exhausted / no_opponents (#812)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      expect(fn).toContain("skipped_fights.push({ index: i + 1, reason: 'exhausted' }")
      expect(fn).toContain("skipped_fights.push({ index: i + 1, reason: 'no_opponents' }")
    })

    it('runFightSequence est entièrement piloté par decideFightTypeForIndex avec forcedPvp', () => {
      const fn = requireAsyncFunction('runFightSequence')
      expect(fn).toContain('decideFightTypeForIndex')
      expect(fn).not.toContain('determineNextFightType(')
    })
  })

  describe('runFightSequence source contract (#1352)', () => {
    const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

    function extractAsyncFunction(source: string, name: string): string | null {
      const start = source.indexOf(`async function ${name}(`)
      if (start === -1) return null
      const bodyStart = source.indexOf('{', start)
      let depth = 0
      for (let i = bodyStart; i < source.length; i++) {
        if (source[i] === '{') depth++
        else if (source[i] === '}') {
          depth--
          if (depth === 0) return source.slice(start, i + 1)
        }
      }
      return null
    }

    function requireAsyncFunction(name: string): string {
      const fn = extractAsyncFunction(qaBotSource, name)
      expect(fn).not.toBeNull()
      if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
      return fn
    }

    it('repasse en PvP après chaque combat boss pour ne pas cliquer le boss à l itération suivante', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const matches = [...fn.matchAll(/captureBossFight\(page, runKey/g)]
      expect(matches.length).toBeGreaterThan(0)
      for (const match of matches) {
        const start = match.index ?? 0
        const continueIdx = fn.indexOf('continue', start)
        expect(continueIdx).toBeGreaterThan(start)
        const block = fn.slice(start, continueIdx)
        expect(block).toContain('togglePveMode(page, false)')
      }
    })
  })

  describe('determineNextFightType déplacé dans qa-bot-helpers', () => {
    it('qa-bot.mjs importe la décision de type depuis le module helpers', () => {
      const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')
      const helperSource = readFileSync(join(process.cwd(), 'src', 'utils', 'qa-bot-helpers.js'), 'utf-8')
      expect(helperSource).toContain('export function determineNextFightType(')
      expect(qaBotSource).toContain('decideFightTypeForIndex')
      expect(qaBotSource).not.toMatch(/^function determineNextFightType\(/m)
    })
  })
})

describe('QA Bot Energy Skip Contract (#1197)', () => {
  describe('shouldSkipForEnergy', () => {
    it('skip quand l energie lue est 0', () => {
      expect(shouldSkipForEnergy(0)).toBe(true)
    })

    it('tente le combat quand l energie est positive', () => {
      expect(shouldSkipForEnergy(1)).toBe(false)
      expect(shouldSkipForEnergy(2)).toBe(false)
      expect(shouldSkipForEnergy(5)).toBe(false)
    })

    it('tente le combat quand la lecture est impossible (null/undefined)', () => {
      expect(shouldSkipForEnergy(null)).toBe(false)
      expect(shouldSkipForEnergy(undefined)).toBe(false)
    })

    it('rejette une lecture douteuse NaN — repli: on tente', () => {
      expect(shouldSkipForEnergy(Number.NaN)).toBe(false)
    })

    it('skip sur une energie negative invalide', () => {
      expect(shouldSkipForEnergy(-1)).toBe(true)
    })
  })

  describe('capFightAttempts', () => {
    it('plafonne les tentatives a l energie disponible (min(fightsPerRun, energy))', () => {
      expect(capFightAttempts(5, 2)).toBe(2)
      expect(capFightAttempts(5, 0)).toBe(0)
      expect(capFightAttempts(3, 2)).toBe(2)
    })

    it('garde le budget plein quand l energie depasse le budget du run', () => {
      expect(capFightAttempts(5, 8)).toBe(5)
      expect(capFightAttempts(5, 5)).toBe(5)
    })

    it('repli sur le budget plein quand la lecture est impossible (null/undefined)', () => {
      expect(capFightAttempts(5, null)).toBe(5)
      expect(capFightAttempts(5, undefined)).toBe(5)
    })
  })

  describe('aggregateSkipReasons', () => {
    it('agrege les motifs de skip en compteurs par motif', () => {
      expect(aggregateSkipReasons([
        { index: 1, reason: 'no_energy' },
        { index: 2, reason: 'no_energy' },
        { index: 3, reason: 'no_energy' },
        { index: 4, reason: 'pve_locked' },
      ])).toEqual({ no_energy: 3, pve_locked: 1 })
    })

    it('retourne un objet vide sans skip', () => {
      expect(aggregateSkipReasons([])).toEqual({})
      expect(aggregateSkipReasons(null)).toEqual({})
      expect(aggregateSkipReasons(undefined)).toEqual({})
    })

    it('classe les entrees sans raison comme unknown sans casser les autres motifs', () => {
      expect(aggregateSkipReasons([{ index: 1 } as { index: number; reason?: string }]))
        .toEqual({ unknown: 1 })
    })
  })

  describe('formatSkipSummary', () => {
    it('rend le format lisible par le tech-lead « skipped: 5 no_energy »', () => {
      expect(formatSkipSummary({ no_energy: 5 })).toBe('skipped: 5 no_energy')
    })

    it('chaine plusieurs motifs', () => {
      expect(formatSkipSummary({ no_energy: 5, no_start: 2 })).toBe('skipped: 5 no_energy, 2 no_start')
    })

    it('retourne une chaine vide quand rien n est skip', () => {
      expect(formatSkipSummary({})).toBe('')
      expect(formatSkipSummary(null)).toBe('')
    })
  })

  describe('runFightSequence source contract (#1197)', () => {
    const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

    function extractAsyncFunction(source: string, name: string): string | null {
      const start = source.indexOf(`async function ${name}(`)
      if (start === -1) return null
      const bodyStart = source.indexOf('{', start)
      let depth = 0
      for (let i = bodyStart; i < source.length; i++) {
        if (source[i] === '{') depth++
        else if (source[i] === '}') {
          depth--
          if (depth === 0) return source.slice(start, i + 1)
        }
      }
      return null
    }

    function requireAsyncFunction(name: string): string {
      const fn = extractAsyncFunction(qaBotSource, name)
      expect(fn).not.toBeNull()
      if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
      return fn
    }

    it('lit l energie avant de cliquer (pas de clic inconditionnel)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const energyIdx = fn.indexOf('shouldSkipForEnergy(')
      expect(energyIdx).toBeGreaterThan(-1)
      const clickIdx = fn.indexOf('fightBtn.click(')
      expect(clickIdx).toBeGreaterThan(energyIdx)
    })

    it('energie a 0 → skip no_energy sans clic ni capture', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const energyIdx = fn.indexOf('shouldSkipForEnergy(')
      const searchingIdx = fn.indexOf('isSearching', energyIdx)
      expect(searchingIdx).toBeGreaterThan(energyIdx)
      const block = fn.slice(energyIdx, searchingIdx)
      expect(block).toContain("reason: 'no_energy'")
      expect(block).toContain('break')
      expect(block).not.toContain('screenshot')
      expect(block).not.toContain('.png')
    })

    it('pve_locked continue de primer sur no_energy (skip d energie evite si isPveLocked)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const energyIdx = fn.indexOf('shouldSkipForEnergy(')
      const condition = fn.slice(energyIdx, energyIdx + 160)
      expect(condition).toContain('!arenaStatus.isPveLocked')
    })

    it('plafonne les tentatives a l energie disponible via capFightAttempts, budget plein en repli null', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const budgetIdx = fn.indexOf('let attemptBudget = fightBudget')
      expect(budgetIdx).toBeGreaterThan(-1)
      const loopIdx = fn.indexOf('i < attemptBudget')
      expect(loopIdx).toBeGreaterThan(budgetIdx)
      const energyIdx = fn.indexOf('const fightsAvailable = arenaStatus.fightsAvailable', budgetIdx)
      expect(energyIdx).toBeGreaterThan(-1)
      const capIdx = fn.indexOf('capFightAttempts(fightBudget, fightsAvailable)', energyIdx)
      expect(capIdx).toBeGreaterThan(energyIdx)
    })

    it('replace le budget apres une creation de personnage (energie fraiche)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      const replaceIdx = fn.indexOf("maybeReplaceExhaustedCharacter(page, runKey, runRecord, 'exhausted-energy')")
      expect(replaceIdx).toBeGreaterThan(-1)
      const budgetResetIdx = fn.indexOf('attemptBudget = fightBudget', replaceIdx)
      expect(budgetResetIdx).toBeGreaterThan(replaceIdx)
    })

    it('expose skipped_summary agrege dans le run (motif agrégé, en plus du detail par index)', () => {
      const fn = requireAsyncFunction('runFightSequence')
      expect(fn).toContain('runRecord.skipped_summary = aggregateSkipReasons(')
      expect(fn).toContain('formatSkipSummary(')
    })

    it('les motifs pve_locked et not_attackable restent distincts et enregistres', () => {
      const fn = requireAsyncFunction('runFightSequence')
      expect(fn).toContain("reason: 'pve_locked'")
      expect(fn).toContain("'not_attackable'")
    })
  })
})

describe('QA Cohort v2 (#1230) — le taux shop redevient sensible au prix', () => {
  // Avant : un seul profil persistant thésaurisait 435 💎 pour une offre min à
  // 24 💎 → real_purchase_rate saturé (83,8 %, 100 % sur les 20 derniers runs) et
  // cinq cycles de hausse des prix +10 % (#1033→#1182) sans effet mesurable.
  // Maintenant : chaque profil plafonne la dépense d'UNE offre à son budget ;
  // un run « budget limited » (abordable mais hors budget) est le signal prix.
  const COHORTS = [
    { name: 'QA-FRESH', minLevel: 1, maxLevel: 5, essenceBudget: 50 },
    { name: 'QA-MID', minLevel: 15, maxLevel: 25, essenceBudget: 40 },
    { name: 'QA-END', minLevel: 30, essenceBudget: 60 },
  ]

  function shopRun(opts: {
    cohort?: { name: string; essence_budget: number | null } | null
    prices: number[]
    essenceBefore: number
    purchased?: boolean
    budgetLimited?: boolean
    fleetMember?: string
    initialLevel?: number
  }): RunRecord {
    return {
      date: '2026-10-19',
      run: 'qa',
      character: 'QA-PERSIST',
      fights: [],
      errors: [],
      fleet_member: opts.fleetMember ?? null,
      initial_level: opts.initialLevel ?? null,
      shop: {
        essence_before: opts.essenceBefore,
        essence_after: opts.essenceBefore,
        purchased: opts.purchased ?? false,
        cost: null,
        item_rarity: null,
      },
      shop_data: {
        offers: opts.prices.map((price, index) => ({ name: `offer-${index}`, rarity: 'rare', price })),
        purchased_offer: opts.purchased ? 0 : null,
        essence_after_purchase: null,
        essence_budget: opts.cohort?.essence_budget ?? null,
        budget_limited: opts.budgetLimited ?? false,
      },
      cohort: opts.cohort ?? null,
    }
  }

  describe('resolveShopCohort', () => {
    it('résout le profil depuis le niveau du personnage au début du run (fallback sans fleet_member)', () => {
      expect(resolveShopCohort(COHORTS, 3)?.name).toBe('QA-FRESH')
      expect(resolveShopCohort(COHORTS, 5)?.name).toBe('QA-FRESH')
      expect(resolveShopCohort(COHORTS, 15)?.name).toBe('QA-MID')
      expect(resolveShopCohort(COHORTS, 25)?.name).toBe('QA-MID')
      expect(resolveShopCohort(COHORTS, 30)?.name).toBe('QA-END')
      expect(resolveShopCohort(COHORTS, 99)?.name).toBe('QA-END')
    })

    it('QA-COHORT-V2: fleet_member prime sur le niveau quand il est dans sa bande', () => {
      expect(resolveShopCohort(COHORTS, 24, null, 'QA-MID')?.name).toBe('QA-MID')
      expect(resolveShopCohort(COHORTS, 35, null, 'QA-END')?.name).toBe('QA-END')
      expect(resolveShopCohort(COHORTS, 4, null, 'QA-FRESH')?.name).toBe('QA-FRESH')
    })

    it('QA-COHORT-V2: fleet_member hors bande reste sans cohorte (pas de bascule)', () => {
      expect(resolveShopCohort(COHORTS, 24, null, 'QA-END')).toBeNull()
      expect(resolveShopCohort(COHORTS, 17, null, 'QA-FRESH')).toBeNull()
      expect(resolveShopCohort(COHORTS, 4, null, 'QA-MID')).toBeNull()
      expect(resolveShopCohort(COHORTS, 15, null, 'QA-END')).toBeNull()
      expect(resolveShopCohort(COHORTS, 28, null, 'QA-END')).toBeNull()
    })

    it('les gaps hors bande restent sans cohorte en fallback level-based', () => {
      expect(resolveShopCohort(COHORTS, 6)).toBeNull()
      expect(resolveShopCohort(COHORTS, 14)).toBeNull()
      expect(resolveShopCohort(COHORTS, 26)).toBeNull()
      expect(resolveShopCohort(COHORTS, 29)).toBeNull()
    })

    it('QA_COHORT force un profil, un nom inconnu rend le run legacy', () => {
      expect(resolveShopCohort(COHORTS, 30, 'QA-FRESH')?.name).toBe('QA-FRESH')
      expect(resolveShopCohort(COHORTS, 3, 'NOPE')).toBeNull()
    })

    it('reste silencieux sans niveau lisible, sans fleet_member ou sans cohortes configurées', () => {
      expect(resolveShopCohort(COHORTS, null)).toBeNull()
      expect(resolveShopCohort(COHORTS, NaN)).toBeNull()
      expect(resolveShopCohort([], 10)).toBeNull()
      expect(resolveShopCohort(undefined, 10)).toBeNull()
      expect(resolveShopCohort(COHORTS, null, null, null)).toBeNull()
    })
  })

  describe('isPurchaseWithinBudget (la règle partagée bot/analyse)', () => {
    it('plafonne la dépense d\'une seule offre', () => {
      expect(isPurchaseWithinBudget(27, 50)).toBe(true)
      expect(isPurchaseWithinBudget(50, 50)).toBe(true)
      expect(isPurchaseWithinBudget(80, 50)).toBe(false)
    })

    it('sans budget, garde la règle d\'affordabilité d\'avant (runs historiques)', () => {
      expect(isPurchaseWithinBudget(27, null)).toBe(true)
      expect(isPurchaseWithinBudget(27, undefined)).toBe(true)
      expect(isPurchaseWithinBudget(27, 0)).toBe(true)
    })

    it('refuse une offre sans prix connu', () => {
      expect(isPurchaseWithinBudget(null, 50)).toBe(false)
      expect(isPurchaseWithinBudget(undefined, 50)).toBe(false)
    })
  })

  describe('computeShopSimulatedAnalysis', () => {
    it('ne compte plus un run bridé par le budget comme un achat', () => {
      const runs = [
        shopRun({ cohort: { name: 'QA-FRESH', essence_budget: 20 }, prices: [27, 53], essenceBefore: 435 }),
        shopRun({ cohort: { name: 'QA-FRESH', essence_budget: 50 }, prices: [27, 53], essenceBefore: 435, purchased: true }),
      ]

      const analysis = computeShopSimulatedAnalysis(runs)

      expect(analysis?.runs_with_shop_data).toBe(2)
      expect(analysis?.would_purchase_runs).toBe(1)
      expect(analysis?.simulated_purchase_rate).toBe(0.5)
      expect(analysis?.budget_limited_runs).toBe(1)
    })

    it('sans cohorte (runs d\'avant #1230), l\'affordabilité seule décide', () => {
      const runs = [shopRun({ prices: [27, 53], essenceBefore: 435 })]

      const analysis = computeShopSimulatedAnalysis(runs)

      expect(analysis?.would_purchase_runs).toBe(1)
      expect(analysis?.budget_limited_runs).toBe(0)
    })
  })

  describe('computeShopRealAnalysis — ventilation par cohorte', () => {
    it('expose taux, budget et runs bridés pour chaque profil', () => {
      const runs = [
        shopRun({ cohort: { name: 'QA-FRESH', essence_budget: 50 }, prices: [27, 53], essenceBefore: 60, purchased: true }),
        shopRun({ cohort: { name: 'QA-FRESH', essence_budget: 50 }, prices: [27, 53], essenceBefore: 90 }),
        shopRun({ cohort: { name: 'QA-END', essence_budget: 400 }, prices: [27, 53], essenceBefore: 435, budgetLimited: true }),
      ]

      const analysis = computeShopRealAnalysis(runs)

      expect(analysis?.budget_limited_runs).toBe(1)
      expect(analysis?.cohorts.map(c => c.cohort)).toEqual(['QA-END', 'QA-FRESH'])

      const fresh = analysis?.cohorts.find(c => c.cohort === 'QA-FRESH')
      expect(fresh).toMatchObject({
        essence_budget: 50,
        runs_with_shop_data: 2,
        runs_with_purchase: 1,
        real_purchase_rate: 0.5,
        budget_limited_runs: 0,
        min_offer_price: 27,
      })

      const end = analysis?.cohorts.find(c => c.cohort === 'QA-END')
      expect(end).toMatchObject({
        essence_budget: 400,
        runs_with_shop_data: 1,
        runs_with_purchase: 0,
        real_purchase_rate: 0,
        budget_limited_runs: 1,
      })
    })

    it('regroupe les runs sans cohorte sous unsegmented (rétrocompatibilité)', () => {
      const runs = [shopRun({ prices: [27], essenceBefore: 300, purchased: true })]

      const analysis = computeShopRealAnalysis(runs)

      expect(analysis?.cohorts).toHaveLength(1)
      expect(analysis?.cohorts[0]).toMatchObject({
        cohort: 'unsegmented',
        essence_budget: null,
        runs_with_purchase: 1,
        real_purchase_rate: 1,
      })
    })

    it('exclut un membre de flotte hors bande de sa cohorte (#1675)', () => {
      const runs = [
        shopRun({
          cohort: { name: 'QA-FRESH', essence_budget: 50 },
          prices: [27],
          essenceBefore: 60,
          purchased: true,
          fleetMember: 'QA-MID',
          initialLevel: 2,
        }),
        shopRun({
          cohort: { name: 'QA-FRESH', essence_budget: 50 },
          prices: [27],
          essenceBefore: 60,
          fleetMember: 'QA-FRESH',
          initialLevel: 3,
        }),
      ]

      const analysis = computeShopRealAnalysis(runs)

      expect(analysis?.cohorts.find(c => c.cohort === 'QA-FRESH')?.runs_with_shop_data).toBe(1)
      expect(analysis?.cohorts.find(c => c.cohort === 'unsegmented')?.runs_with_shop_data).toBe(1)
    })

    it('exclut un QA-FRESH sur-max de sa cohorte (#1675)', () => {
      const runs = [
        shopRun({
          cohort: { name: 'QA-FRESH', essence_budget: 50 },
          prices: [27],
          essenceBefore: 60,
          fleetMember: 'QA-FRESH',
          initialLevel: 9,
        }),
      ]

      const analysis = computeShopRealAnalysis(runs)

      expect(analysis?.cohorts.map(c => c.cohort)).toEqual(['unsegmented'])
    })
  })

  describe('suggestions de prix', () => {
    it('signale un taux porté par des runs bridés par l\'instrument', () => {
      const runs = Array.from({ length: 10 }, () =>
        shopRun({
          cohort: { name: 'QA-FRESH', essence_budget: 20 },
          prices: [27, 53],
          essenceBefore: 435,
          budgetLimited: true,
        }),
      )

      const analysis = computeShopRealAnalysis(runs)
      const suggestions = shopRealSuggestions(analysis)

      expect(suggestions.some(s => s.includes('consider lowering') || s.includes('Consider lowering'))).toBe(true)
      expect(suggestions.some(s => s.includes('QA cohort budgets') && s.includes('price signal'))).toBe(true)
    })
  })
})

describe('QA Bot Cohort v2 Contract (#1230, #1450)', () => {
  // Le miroir ci-dessus couvre la logique d'analyse ; ce contrat verrouille le
  // câblage réel dans le bot : profil résolu une fois au début du run, budget
  // appliqué à la décision d'achat, cohorte transmise au test shop et
  // enregistrée dans le run record (sans quoi la ventilation par cohorte
  // resterait vide et le taux shop retomberait sur la thésaurisation).
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  it('résout le profil au début du run avec priorité fleet_member (QA-COHORT-V2)', () => {
    expect(qaBotSource).toContain('resolveShopCohort(config.cohorts, runRecord.initial_level, config.cohort, runRecord.fleet_member)')
    expect(qaBotSource).toContain('runRecord.cohort = { name: cohort.name, essence_budget: cohort.essenceBudget }')
  })

  it('applique le budget de cohorte à chaque offre avant d\'acheter', () => {
    expect(qaBotSource).toContain('isPurchaseWithinBudget(price, essenceBudget)')
    expect(qaBotSource).toContain('shopResult.shop_data.budget_limited = true')
    expect(qaBotSource).toContain('shopResult.shop_data.budget_blocked_price = budgetBlockedPrice')
  })

  it('transmet la cohorte au test shop et documente le refus d\'achat', () => {
    expect(qaBotSource).toContain('testShopSystem(page, runKey, shopLevel, runRecord.cohort)')
    expect(qaBotSource).toContain('async function testShopSystem(page, runKey, characterLevel = null, cohort = null)')
  })

  it('marque un membre de flotte hors bande et persiste l\'état de reseed (#1675)', () => {
    expect(qaBotSource).toContain('resolveFleetBandViolation(fleetMember, runRecord.initial_level)')
    expect(qaBotSource).toContain('band_violation')
    expect(qaBotSource).toContain('needs_reseed')
    expect(qaBotSource).toContain('persistent_reset_ready: nextState.persistent_reset_ready === true')
  })

  it('rejoue un membre en échec avec son propre personnage, jamais un perso frais (#1675)', () => {
    expect(qaBotSource).not.toContain('loginOrCreateDailyCharacter(page, runKey, null)')
  })
})

// ── XP win/loss by fight type (#1303) ──
// The global XP win/loss ratio mixes PvP (100/25), idle, boss (~478 XP) and
// PvE economies. Boss defeats alone drag the loss average up and make the
// matchmaking signal unreadable, so the report must expose a per-type
// breakdown and only flag matchmaking on the PvP bucket.

type XpFightType = 'pvp' | 'idle' | 'boss' | 'pve'

interface XpTypeBreakdownMirror {
  win_avg: number
  loss_avg: number
  ratio: number
  n_win: number
  n_loss: number
}

function isBossFightMirror(f: FightRecord): boolean {
  return f.fight_type === 'boss' || (typeof f.monster_name === 'string' && f.monster_name.trim() === 'VOID TITAN')
}

function fightTypeOfMirror(f: FightRecord): XpFightType {
  if (isBossFightMirror(f)) return 'boss'
  if (f.fight_type === 'pve') return 'pve'
  if (f.fight_type === 'idle') return 'idle'
  return 'pvp'
}

function computeXpTypeBreakdownMirror(fights: FightRecord[]): XpTypeBreakdownMirror {
  const winXp = fights
    .filter((f): f is FightRecord & { xp: number } => f.result === 'victory' && typeof f.xp === 'number')
    .map(f => f.xp)
  const lossXp = fights
    .filter((f): f is FightRecord & { xp: number } => f.result === 'defeat' && typeof f.xp === 'number')
    .map(f => f.xp)
  const winAvg = winXp.length > 0 ? winXp.reduce((s, v) => s + v, 0) / winXp.length : 0
  const lossAvg = lossXp.length > 0 ? lossXp.reduce((s, v) => s + v, 0) / lossXp.length : 0
  const ratio = winAvg > 0 && lossAvg > 0 ? winAvg / lossAvg : 0
  return {
    win_avg: Math.round(winAvg * 100) / 100,
    loss_avg: Math.round(lossAvg * 100) / 100,
    ratio: Math.round(ratio * 100) / 100,
    n_win: winXp.length,
    n_loss: lossXp.length,
  }
}

function computeXpByFightTypeMirror(
  fights: FightRecord[],
  idleFights: IdleFightRecord[],
): Record<XpFightType, XpTypeBreakdownMirror> {
  const idleFromFights = fights.filter(f => fightTypeOfMirror(f) === 'idle')
  const idleAsFights = idleFights.map(f => ({
    result: f.result,
    xp: f.xp,
    fight_duration_ms: 0,
    fight_type: 'idle' as const,
  }))
  return {
    pvp: computeXpTypeBreakdownMirror(fights.filter(f => fightTypeOfMirror(f) === 'pvp')),
    idle: computeXpTypeBreakdownMirror([...idleFromFights, ...idleAsFights]),
    boss: computeXpTypeBreakdownMirror(fights.filter(f => f.fight_type === 'boss')),
    pve: computeXpTypeBreakdownMirror(fights.filter(f => fightTypeOfMirror(f) === 'pve')),
  }
}

const MIN_PVP_XP_FIGHTS = 20

function xpRatioSuggestions(
  xpByFightType: Record<XpFightType, XpTypeBreakdownMirror>,
  recentPvpCoverage: number,
): string[] {
  const out: string[] = []
  const pvp = xpByFightType.pvp
  if (recentPvpCoverage < MIN_PVP_XP_FIGHTS) return out
  if (pvp.n_win === 0 || pvp.n_loss === 0) return out
  if (pvp.ratio < 2) out.push('matchmaking')
  if (pvp.ratio > 8) out.push('punishing')
  return out
}

describe('QA XP Win/Loss By Fight Type (#1303)', () => {
  function pvp(result: 'victory' | 'defeat', xp: number): FightRecord {
    return { result, xp, fight_duration_ms: 5000, fight_type: 'pvp' }
  }
  function boss(result: 'victory' | 'defeat', xp: number): FightRecord {
    return { result, xp, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' }
  }
  function pve(result: 'victory' | 'defeat', xp: number): FightRecord {
    return { result, xp, fight_duration_ms: 5000, fight_type: 'pve', monster_name: 'GOBLIN' }
  }
  function idleRecord(result: 'victory' | 'defeat', xp: number): IdleFightRecord {
    return { result, xp, essence: 0.1, monster: 'GOBLIN' }
  }

  function pollutedFights(): { fights: FightRecord[]; idle: IdleFightRecord[] } {
    const fights: FightRecord[] = [
      ...Array.from({ length: 25 }, () => pvp('victory', 100)),
      ...Array.from({ length: 5 }, () => pvp('defeat', 25)),
      ...Array.from({ length: 2 }, () => boss('victory', 500)),
      ...Array.from({ length: 24 }, () => boss('defeat', 478)),
      ...Array.from({ length: 4 }, () => pve('victory', 87)),
      ...Array.from({ length: 1 }, () => pve('defeat', 25)),
    ]
    const idle: IdleFightRecord[] = [
      ...Array.from({ length: 7 }, () => idleRecord('victory', 51)),
      ...Array.from({ length: 3 }, () => idleRecord('defeat', 51)),
    ]
    return { fights, idle }
  }

  it('isole le ratio PvP de l’économie boss/idle/PvE', () => {
    const { fights, idle } = pollutedFights()
    const breakdown = computeXpByFightTypeMirror(fights, idle)

    expect(breakdown.pvp).toMatchObject({ win_avg: 100, loss_avg: 25, ratio: 4, n_win: 25, n_loss: 5 })
    expect(breakdown.boss).toMatchObject({ win_avg: 500, loss_avg: 478, n_win: 2, n_loss: 24 })
    expect(breakdown.pve).toMatchObject({ win_avg: 87, loss_avg: 25, ratio: 3.48, n_win: 4, n_loss: 1 })
    expect(breakdown.idle.n_win).toBe(7)
    expect(breakdown.idle.n_loss).toBe(3)
    expect(breakdown.idle.win_avg).toBe(51)
  })

  it('le ratio global est pollué alors que le PvP pur est à la cible', () => {
    const { fights } = pollutedFights()
    const wins = fights.filter(f => f.result === 'victory' && f.xp !== null)
    const losses = fights.filter(f => f.result === 'defeat' && f.xp !== null)
    const globalRatio =
      (wins.reduce((s, f) => s + (f.xp ?? 0), 0) / wins.length) /
      (losses.reduce((s, f) => s + (f.xp ?? 0), 0) / losses.length)

    const breakdown = computeXpByFightTypeMirror(fights, [])
    expect(globalRatio).toBeLessThan(1.5)
    expect(breakdown.pvp.ratio).toBe(4)
  })

  it('ne déclenche aucune suggestion matchmaking sous 20 combats PvP récents', () => {
    const { fights, idle } = pollutedFights()
    const breakdown = computeXpByFightTypeMirror(fights, idle)
    expect(xpRatioSuggestions(breakdown, 19)).toEqual([])
  })

  it('déclenche la suggestion matchmaking PvP quand la couverture récente est suffisante', () => {
    const { fights, idle } = pollutedFights()
    const breakdown = computeXpByFightTypeMirror(fights, idle)
    breakdown.pvp.ratio = 1.7
    expect(xpRatioSuggestions(breakdown, 20)).toEqual(['matchmaking'])
  })

  it('ignore un ratio global bas si le PvP ne porte pas assez de combats', () => {
    const breakdown = computeXpByFightTypeMirror([], [])
    expect(xpRatioSuggestions(breakdown, 0)).toEqual([])
  })

  describe('analyze-qa-stats.ts source contract (#1303)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    it('expose xp_by_fight_type avec les quatre économies', () => {
      expect(source).toContain('xp_by_fight_type')
      expect(source).toContain('computeXpTypeBreakdown')
      expect(source).toContain('n_win')
      expect(source).toContain('n_loss')
    })

    it('conserve les métriques globales pour la rétrocompatibilité du tech-lead', () => {
      expect(source).toContain('avg_xp_per_fight:')
      expect(source).toContain('xp_win_loss_ratio:')
    })

    it('gate la suggestion matchmaking sur le ratio PvP et la couverture récente', () => {
      expect(source).toContain('MIN_PVP_XP_FIGHTS')
      expect(source).toContain('recentPvpCoverage')
      expect(source).toContain('xpByFightType.pvp')
      expect(source).not.toContain('#570/#725')
    })
  })
})

// ── XP boss bucket bounded to fight_type boss (#1342) ──
// VOID TITAN emitted as 'pve' is still a boss fight for the count/win rate,
// but its XP must not feed the boss economy: those legacy records carry
// ~574 XP per defeat and made xp_by_fight_type.boss unreadable. #1340 removed
// them from pve_analysis; the per-type breakdown needs the same bound.
describe('QA XP boss bucket bounded to fight_type boss (#1342)', () => {
  function pveVoidTitanDefeat(xp: number | null): FightRecord {
    return { result: 'defeat', xp, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' }
  }
  function bossCapture(result: 'victory' | 'defeat', xp: number): FightRecord {
    return { result, xp, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' }
  }

  it("n'attribue pas l'XP des défaites VOID TITAN émises en pve au bucket boss", () => {
    const fights: FightRecord[] = [
      ...Array.from({ length: 14 }, () => pveVoidTitanDefeat(574.36)),
      bossCapture('defeat', 0),
    ]
    const breakdown = computeXpByFightTypeMirror(fights, [])
    expect(breakdown.boss.n_loss).toBe(1)
    expect(breakdown.boss.loss_avg).toBe(0)
  })

  it('laisse le bucket boss vide quand seuls des records pve VOID TITAN portent de XP', () => {
    const fights: FightRecord[] = [pveVoidTitanDefeat(574), pveVoidTitanDefeat(null)]
    const breakdown = computeXpByFightTypeMirror(fights, [])
    expect(breakdown.boss).toMatchObject({ win_avg: 0, loss_avg: 0, ratio: 0, n_win: 0, n_loss: 0 })
  })

  it('conserve les victoires et défaites du chemin captureBossFight', () => {
    const fights: FightRecord[] = [
      bossCapture('victory', 500),
      bossCapture('defeat', 478),
      pveVoidTitanDefeat(574),
    ]
    const breakdown = computeXpByFightTypeMirror(fights, [])
    expect(breakdown.boss).toMatchObject({ win_avg: 500, loss_avg: 478, ratio: 1.05, n_win: 1, n_loss: 1 })
  })

  describe('analyze-qa-stats.ts source contract (#1342)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    it('alimente xp_by_fight_type.boss avec les seuls records fight_type boss', () => {
      expect(source).toContain('computeXpTypeBreakdown(bossXpCaptureFights)')
    })
  })
})

const RECENT_WINDOW_RUNS_MIRROR = 30

type EssenceFlow = NonNullable<NonNullable<RunRecord['essence']>['flow']>

interface EssenceFlowSampleSizes {
  idle_gained: number
  forge_net: number
  shop_spent: number
  salvage_gained: number
  fusion_cost: number
  upgrade_cost: number
}

function computeEssenceFlowSampleSizes(runs: RunRecord[]): EssenceFlowSampleSizes {
  const flows = runs
    .map(r => r.essence?.flow)
    .filter((f): f is EssenceFlow => f !== null && f !== undefined)
  const count = (key: keyof EssenceFlow): number => flows.filter(f => typeof f[key] === 'number').length
  return {
    idle_gained: count('idle_gained'),
    forge_net: count('forge_net'),
    shop_spent: count('shop_cost'),
    salvage_gained: count('salvage_gained'),
    fusion_cost: count('fusion_cost'),
    upgrade_cost: count('upgrade_cost'),
  }
}

describe('QA Recent-Window Aggregates (#1340)', () => {
  describe('computeShopSimulatedAnalysis — prix bornés à la fenêtre récente', () => {
    function shopRun(date: string, prices: number[], essenceBefore = 200): RunRecord {
      return {
        date, run: date, character: 'QA', fights: [], errors: [],
        shop: { essence_before: essenceBefore },
        shop_data: { offers: prices.map((price, i) => ({ name: `Offer ${i}`, rarity: 'common', price })) },
      }
    }

    it('ignore les prix pré-#1265 (18/350) portés par les runs hors fenêtre', () => {
      const legacy = shopRun('2026-08-25T05:00:00.000Z', [18, 350])
      const recent = Array.from({ length: RECENT_WINDOW_RUNS_MIRROR }, (_, i) =>
        shopRun(`2026-10-${String((i % 28) + 1).padStart(2, '0')}T05:00:00.000Z`, [30, 58, 50, 88])
      )
      const result = computeShopSimulatedAnalysis([legacy, ...recent])
      expect(result).not.toBeNull()
      expect(result!.min_offer_price).toBe(30)
      expect(result!.max_offer_price).toBe(88)
      expect(result!.avg_offer_price).toBe(56.5)
    })

    it('garde les prix de la fenêtre courante quand aucun run historique ne subsiste', () => {
      const runs = [shopRun('2026-10-29T05:00:00.000Z', [30, 58, 50])]
      const result = computeShopSimulatedAnalysis(runs)
      expect(result!.min_offer_price).toBe(30)
      expect(result!.max_offer_price).toBe(58)
    })

    it('conserve les compteurs de runs et le funnel sur le corpus complet', () => {
      const legacy = shopRun('2026-08-25T05:00:00.000Z', [18, 350])
      const recent = Array.from({ length: RECENT_WINDOW_RUNS_MIRROR }, (_, i) =>
        shopRun(`2026-10-${String((i % 28) + 1).padStart(2, '0')}T05:00:00.000Z`, [30, 58, 50, 88])
      )
      const result = computeShopSimulatedAnalysis([legacy, ...recent])
      expect(result!.runs_with_shop_data).toBe(31)
    })
  })

  describe('computeShopRealAnalysis — min_offer_price borné à la fenêtre récente', () => {
    function cohortRun(date: string, prices: number[], cohort: { name: string; essence_budget: number | null } | null): RunRecord {
      return {
        date, run: date, character: 'QA', fights: [], errors: [],
        shop: { essence_before: 300 },
        shop_data: { offers: prices.map((price, i) => ({ name: `Offer ${i}`, rarity: 'common', price })) },
        cohort,
      }
    }

    it("n'hérite plus du plancher pré-#726 (18) pour la cohorte unsegmented", () => {
      const legacy = cohortRun('2026-08-25T05:00:00.000Z', [18, 350], null)
      const recent = Array.from({ length: RECENT_WINDOW_RUNS_MIRROR }, (_, i) =>
        cohortRun(`2026-10-${String((i % 28) + 1).padStart(2, '0')}T05:00:00.000Z`, [30, 88], { name: 'QA-END', essence_budget: 60 })
      )
      const analysis = computeShopRealAnalysis([legacy, ...recent])
      expect(analysis).not.toBeNull()
      const unsegmented = analysis!.cohorts.find(c => c.cohort === 'unsegmented')
      expect(unsegmented).toBeDefined()
      expect(unsegmented!.min_offer_price).toBeNull()
      const end = analysis!.cohorts.find(c => c.cohort === 'QA-END')
      expect(end!.min_offer_price).toBe(30)
    })

    it('garde le min de la cohorte quand tous ses runs sont dans la fenêtre', () => {
      const runs = [cohortRun('2026-10-29T05:00:00.000Z', [30, 58], { name: 'QA-MID', essence_budget: 40 })]
      const analysis = computeShopRealAnalysis(runs)
      expect(analysis!.cohorts[0].min_offer_price).toBe(30)
    })
  })

  describe('computeBossFightStats — XP limitée au chemin captureBossFight', () => {
    it("n'attribue pas l'XP PvE des défaites VOID TITAN à boss_avg_xp_per_loss", () => {
      const fights: FightRecord[] = [
        { result: 'defeat', xp: 574, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: 894, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: 0, fight_duration_ms: 30000, fight_type: 'boss', monster_name: 'VOID TITAN' },
      ]
      const stats = computeBossFightStats(fights)
      expect(stats.boss_fights).toBe(3)
      expect(stats.boss_win_rate).toBe(0)
      expect(stats.boss_avg_xp_per_loss).toBe(0)
    })

    it('retourne null quand seuls des records pve classés boss portent de l XP', () => {
      const fights: FightRecord[] = [
        { result: 'defeat', xp: 574, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: null, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' },
      ]
      const stats = computeBossFightStats(fights)
      expect(stats.boss_fights).toBe(2)
      expect(stats.boss_win_rate).toBe(0)
      expect(stats.boss_avg_xp_per_loss).toBeNull()
      expect(stats.boss_avg_xp_per_fight).toBeNull()
    })

    it('garde boss_fights et le win rate sur la classification isBossFight', () => {
      const fights: FightRecord[] = [
        { result: 'victory', xp: 360, fight_duration_ms: 20000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        { result: 'defeat', xp: 700, fight_duration_ms: 30000, fight_type: 'pve', monster_name: 'VOID TITAN' },
      ]
      const stats = computeBossFightStats(fights)
      expect(stats.boss_fights).toBe(2)
      expect(stats.boss_win_rate).toBe(0.5)
      expect(stats.boss_avg_xp_per_fight).toBe(360)
      expect(stats.boss_avg_xp_per_loss).toBeNull()
    })
  })

  describe('essence flow sample sizes', () => {
    it('expose un n par moyenne, sur des dénominateurs distincts', () => {
      const runs: RunRecord[] = [
        {
          date: '2026-10-29', run: 'r1', character: 'QA', fights: [], errors: [],
          essence: { flow: { idle_gained: 12, forge_net: null, shop_cost: null, salvage_gained: null, fusion_cost: null, upgrade_cost: null } },
        },
        {
          date: '2026-10-29', run: 'r2', character: 'QA', fights: [], errors: [],
          essence: { flow: { idle_gained: null, forge_net: null, shop_cost: 50, salvage_gained: 8, fusion_cost: null, upgrade_cost: null } },
        },
        {
          date: '2026-10-29', run: 'r3', character: 'QA', fights: [], errors: [],
          essence: { flow: { idle_gained: null, forge_net: -4, shop_cost: null, salvage_gained: null, fusion_cost: 20, upgrade_cost: 15 } },
        },
      ]
      expect(computeEssenceFlowSampleSizes(runs)).toEqual({
        idle_gained: 1,
        forge_net: 1,
        shop_spent: 1,
        salvage_gained: 1,
        fusion_cost: 1,
        upgrade_cost: 1,
      })
    })

    it('compte zéro quand aucun run ne porte de flow', () => {
      expect(computeEssenceFlowSampleSizes([])).toEqual({
        idle_gained: 0,
        forge_net: 0,
        shop_spent: 0,
        salvage_gained: 0,
        fusion_cost: 0,
        upgrade_cost: 0,
      })
    })
  })

  describe('analyze-qa-stats.ts source contract (#1340)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    it('borne les prix shop à la fenêtre récente', () => {
      expect(source).toContain('computeRecentOfferPriceStats')
      expect(source).toContain('RECENT_WINDOW_RUNS')
    })

    it('limite les métriques XP boss aux records fight_type boss', () => {
      expect(source).toContain('bossXpCaptureFights')
    })

    it('expose un n par moyenne du flow essence', () => {
      expect(source).toContain('flow_sample_sizes')
    })
  })
})

describe('QA Bot Loadout Fidelity Contract (#1344)', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  function requireAsyncFunction(name: string): string {
    const fn = extractAsyncFunction(qaBotSource, name)
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
    return fn
  }

  it('équipe l’item du lootbox avant de fermer l’inventaire', () => {
    const fn = requireAsyncFunction('handleDailyLootbox')
    expect(fn).toContain('.inv-loadout-slot.filled')
    expect(fn).toContain('Equipped lootbox item')
    const equipIdx = fn.indexOf('equipLootboxItem(page, rewardName)')
    const closeIdx = fn.lastIndexOf('closeInventory')
    expect(equipIdx).toBeGreaterThan(-1)
    expect(closeIdx).toBeGreaterThan(equipIdx)
    const equipFn = requireAsyncFunction('equipItemInInventory')
    expect(equipFn).toContain('aria-label^="Equip "')
  })

  it('remplit les slots vides restants avec l’inventaire', () => {
    expect(qaBotSource).toContain('fillEmptyLoadoutSlots(page)')
    const fn = requireAsyncFunction('fillEmptyLoadoutSlots')
    expect(fn).toContain('.inv-loadout-slot.empty')
    expect(fn).toContain('equipItemInInventory(page, firstItem)')
    const equipFn = requireAsyncFunction('equipItemInInventory')
    expect(equipFn).toContain('aria-label^="Equip "')
  })

  it('ne salvage jamais un item équipé', () => {
    const fn = requireAsyncFunction('testForgeSystem')
    expect(fn).toContain('pickSalvageCard(page, equippedItemNames)')
    expect(fn).toContain('equippedItemNames')
    const pickFn = requireAsyncFunction('pickSalvageCard')
    expect(pickFn).toContain('.forge-item-card:not(.salvaged-item)')
    expect(pickFn).toContain('isEquippedItemName')
  })

  it('transmet le loadout équipé au test forge', () => {
    const runFn = requireAsyncFunction('run')
    expect(runFn).toContain('testForgeSystem(page, runKey, forgeLevel, equippedItemNames)')
  })
})

describe('QA Bot Loadout Backfill Before Early Exit Contract (#1347)', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  function extractAsyncFunction(source: string, name: string): string | null {
    const start = source.indexOf(`async function ${name}(`)
    if (start === -1) return null
    const bodyStart = source.indexOf('{', start)
    let depth = 0
    for (let i = bodyStart; i < source.length; i++) {
      if (source[i] === '{') depth++
      else if (source[i] === '}') {
        depth--
        if (depth === 0) return source.slice(start, i + 1)
      }
    }
    return null
  }

  function requireAsyncFunction(name: string): string {
    const fn = extractAsyncFunction(qaBotSource, name)
    expect(fn).not.toBeNull()
    if (fn === null) throw new Error(`qa-bot.mjs missing async function ${name}()`)
    return fn
  }

  it('remplit les slots vides avant la sortie anticipée already-opened', () => {
    const fn = requireAsyncFunction('handleDailyLootbox')
    const fillIdx = fn.indexOf('fillEmptyLoadoutSlots(page)')
    const alreadyOpenedIdx = fn.indexOf("reason: 'already-opened'")
    expect(fillIdx).toBeGreaterThan(-1)
    expect(alreadyOpenedIdx).toBeGreaterThan(-1)
    expect(fillIdx).toBeLessThan(alreadyOpenedIdx)
  })

  it('remplit les slots vides avant toutes les sorties anticipées où l’inventaire est ouvert', () => {
    const fn = requireAsyncFunction('handleDailyLootbox')
    const fillIdx = fn.indexOf('fillEmptyLoadoutSlots(page)')
    expect(fillIdx).toBeGreaterThan(-1)
    for (const reason of ['lootbox-button-missing', 'already-opened', 'inventory-full', 'unexpected-label']) {
      const reasonIdx = fn.indexOf(`reason: '${reason}'`)
      expect(reasonIdx).toBeGreaterThan(-1)
      expect(fillIdx).toBeLessThan(reasonIdx)
    }
  })

  it('ouvre l’inventaire avant de remplir les slots vides', () => {
    const fn = requireAsyncFunction('handleDailyLootbox')
    const openIdx = fn.indexOf('inventoryBtn.click()')
    const fillIdx = fn.indexOf('fillEmptyLoadoutSlots(page)')
    expect(openIdx).toBeGreaterThan(-1)
    expect(fillIdx).toBeGreaterThan(openIdx)
  })
})

const IDLE_ESSENCE_HIGH_PER_RUN = 15

interface EssenceSuggestionInput {
  runs_with_essence_data: number
  runs_with_flow_data: number
  avg_essence_gained_per_run: number
  avg_initial_essence: number
  avg_idle_essence_gained: number | null
  avg_shop_spent: number | null
  avg_salvage_gained: number | null
  avg_fusion_cost: number | null
  avg_upgrade_cost: number | null
}

function formatEssenceDelta(value: number): string {
  const fixed = value.toFixed(2)
  return value > 0 ? `+${fixed}` : fixed
}

function essenceSuggestions(a: EssenceSuggestionInput): string[] {
  const out: string[] = []
  if (a.runs_with_essence_data < 3) return out
  if (a.avg_essence_gained_per_run > 20) {
    out.push(`High essence gain (avg ${formatEssenceDelta(a.avg_essence_gained_per_run)}/run). Consider adjusting salvage yields.`)
  }
  if (a.avg_essence_gained_per_run < 1 && a.avg_initial_essence > 50) {
    const shop = a.avg_shop_spent ?? 0
    const upgrade = a.avg_upgrade_cost ?? 0
    const fusion = a.avg_fusion_cost ?? 0
    const negligibleSpending = shop < 1 && upgrade < 1 && fusion < 1
    if (negligibleSpending) {
      out.push(`Low essence gain (avg ${formatEssenceDelta(a.avg_essence_gained_per_run)}/run). Players may be hoarding essence.`)
    } else {
      out.push(`Essence net change is ${formatEssenceDelta(a.avg_essence_gained_per_run)}/run with observed spending (shop ${shop.toFixed(2)}, upgrade ${upgrade.toFixed(2)}, fusion ${fusion.toFixed(2)}).`)
    }
  }
  if (a.runs_with_flow_data >= 3) {
    if (a.avg_idle_essence_gained !== null && a.avg_idle_essence_gained > IDLE_ESSENCE_HIGH_PER_RUN) {
      out.push(`High idle essence gain (avg ${a.avg_idle_essence_gained.toFixed(2)}/run). Consider reducing IDLE_CONFIG.ESSENCE.BASE_RATE (${IDLE_CONFIG.ESSENCE.BASE_RATE}) or LEVEL_SCALE (${IDLE_CONFIG.ESSENCE.LEVEL_SCALE}).`)
    }
    if (a.avg_salvage_gained !== null && a.avg_salvage_gained > 30) {
      out.push(`High salvage essence gain (avg ${formatEssenceDelta(a.avg_salvage_gained)}/run). Salvage yields may need reduction.`)
    }
  }
  return out
}

function statBalanceSuggestions(avgInitialStats: Record<string, number>): string[] {
  const out: string[] = []
  const statVals = Object.entries(avgInitialStats)
    .filter(([key]) => isStatKey(key))
    .map(([, v]) => v)
  const spread = statVals.length > 0 ? Math.max(...statVals) - Math.min(...statVals) : 0
  if (spread < 1 && statVals.length >= 6) {
    out.push(`All initial stats are nearly identical (spread=${spread.toFixed(1)}). Random stat generation may need more variance.`)
  }
  return out
}

describe('QA balance suggestions — no false positives (#1364)', () => {
  function payload20261110(): EssenceSuggestionInput {
    return {
      runs_with_essence_data: 10,
      runs_with_flow_data: 10,
      avg_essence_gained_per_run: -4.25,
      avg_initial_essence: 147,
      avg_idle_essence_gained: 0.51,
      avg_shop_spent: 14.95,
      avg_salvage_gained: 15.46,
      avg_fusion_cost: 0,
      avg_upgrade_cost: 18.25,
    }
  }

  it("n'émet aucune des trois suggestions fautives du rapport 2026-11-10", () => {
    const suggestions = essenceSuggestions(payload20261110())
    expect(suggestions.some(s => s.includes('High idle essence gain'))).toBe(false)
    expect(suggestions.some(s => s.includes('hoarding'))).toBe(false)
    expect(suggestions.some(s => s.includes('+-'))).toBe(false)
  })

  it('formate le gain net signé sans le préfixe +', () => {
    const suggestions = essenceSuggestions(payload20261110())
    expect(suggestions.some(s => s.includes('-4.25/run'))).toBe(true)
    expect(suggestions.some(s => s.includes('+4.25'))).toBe(false)
  })

  it("conserve l'alerte thésaurisation quand aucune dépense n'est observée", () => {
    const suggestions = essenceSuggestions({
      ...payload20261110(),
      avg_shop_spent: 0,
      avg_upgrade_cost: 0,
      avg_fusion_cost: 0,
    })
    expect(suggestions.some(s => s.includes('hoarding'))).toBe(true)
    expect(suggestions.some(s => s.includes('-4.25/run'))).toBe(true)
  })

  it("déclenche l'alerte idle au-delà de 15 💎/run", () => {
    const suggestions = essenceSuggestions({
      ...payload20261110(),
      avg_idle_essence_gained: 20,
    })
    expect(suggestions.some(s => s.includes('High idle essence gain (avg 20.00/run)'))).toBe(true)
    expect(suggestions.some(s => s.includes(String(IDLE_CONFIG.ESSENCE.BASE_RATE)))).toBe(true)
  })

  it('ne compare plus la moyenne des stats à un plafond inexistant', () => {
    const suggestions = statBalanceSuggestions({ str: 20, vit: 16.4, dex: 17, luk: 15, int: 18, foc: 16 })
    expect(suggestions.some(s => s.includes('STATS.MAX_VALUE'))).toBe(false)
    expect(suggestions.some(s => s.includes('STATS.MIN_VALUE'))).toBe(false)
    expect(suggestions.some(s => s.includes('Average initial'))).toBe(false)
  })

  describe('analyze-qa-stats.ts source contract (#1364)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    it('aligne le seuil idle sur la règle documentée de 15 💎/run', () => {
      expect(source).toContain('IDLE_ESSENCE_HIGH_PER_RUN')
      expect(source).not.toContain('avg_idle_essence_per_fight > 0.5')
      expect(source).not.toContain('BASE_RATE (0.12)')
      expect(source).not.toContain('LEVEL_SCALE (0.05)')
    })

    it('lit les constantes idle depuis IDLE_CONFIG', () => {
      expect(source).toContain("from '../src/config/idleConfig'")
      expect(source).toContain('IDLE_CONFIG.ESSENCE.BASE_RATE')
      expect(source).toContain('IDLE_CONFIG.ESSENCE.LEVEL_SCALE')
    })

    it('ne référence plus STATS.MIN_VALUE / STATS.MAX_VALUE', () => {
      expect(source).not.toContain('STATS.MAX_VALUE')
      expect(source).not.toContain('STATS.MIN_VALUE')
    })

    it('ne conclut à la thésaurisation que sans dépense observée', () => {
      expect(source).toContain('negligibleSpending')
      expect(source).toContain('formatEssenceDelta')
    })
  })
})

describe('AGENTS.md — seuil idle documenté (#1366)', () => {
  const agentsMd = readFileSync(join(process.cwd(), 'AGENTS.md'), 'utf-8')
  const techLeadSection = agentsMd.slice(
    agentsMd.indexOf('## Tech Lead Agent'),
    agentsMd.indexOf('## QA Tester Agent'),
  )

  it('documente la constante et le seuil de 15 💎/run', () => {
    expect(techLeadSection).toContain('IDLE_ESSENCE_HIGH_PER_RUN')
    expect(techLeadSection).toContain('15 💎/run')
    expect(techLeadSection).toContain('scripts/analyze-qa-stats.ts')
  })

  it('exige 3 runs avec données de flux avant tout verdict idle', () => {
    expect(techLeadSection).toContain('runs_with_flow_data >= 3')
  })

  it('décrit le protocole de décision balance associé', () => {
    expect(techLeadSection).toContain('BASE_RATE')
    expect(techLeadSection).toContain('LEVEL_SCALE')
    expect(techLeadSection).toContain('src/config/idleConfig.ts')
    expect(techLeadSection).toContain('api/idle-processor')
    expect(techLeadSection).toContain('salvage')
    expect(techLeadSection).toContain('Fenêtre récente')
  })
})

// ── Level progression session sample (#1374) ──
// Le bot QA tourne toutes les 3 h mais la partie ne donne que 5 combats par
// jour : chaque run porte un seul combat par construction. Exiger 3 combats
// dans UN run rend donc la mesure impossible (0 échantillon depuis #1373).
// Les runs consécutifs d'un même personnage sont agrégés en sessions de
// ≥MIN_SESSION_FIGHTS combats ; le gain va du niveau initial du premier run au
// niveau final du dernier, ce qui capture aussi les niveaux gagnés en idle
// entre deux runs.

const MIN_SESSION_FIGHTS = 3
const MIN_LEVEL_PROGRESSION_SESSIONS = 5

interface SessionProgressionSample {
  sessions: number
  avg_level_gained: number | null
}

interface ProgressionSession {
  fights: number
  gain: number
}

function buildProgressionSessions(runs: RunRecord[]): ProgressionSession[] {
  const sessions: ProgressionSession[] = []
  let current: {
    character: string | null
    characterType: 'fresh' | 'persistent' | null
    initial: number
    final: number
    fights: number
  } | null = null
  const flush = () => {
    if (current !== null && current.fights >= MIN_SESSION_FIGHTS) {
      sessions.push({ fights: current.fights, gain: current.final - current.initial })
    }
    current = null
  }
  for (const r of runs) {
    const initialLevel = r.initial_level
    const finalLevel = r.final_stats?.level
    if (isCharacterReplacedRun(r) || typeof initialLevel !== 'number' || typeof finalLevel !== 'number') {
      flush()
      continue
    }
    const character = r.character ?? null
    const characterType = r.character_type ?? null
    if (
      current === null ||
      current.character !== character ||
      current.characterType !== characterType ||
      initialLevel < current.final
    ) {
      flush()
      current = { character, characterType, initial: initialLevel, final: initialLevel, fights: 0 }
    }
    current.fights += r.fights?.length ?? 0
    current.final = finalLevel
    if (current.fights >= MIN_SESSION_FIGHTS) flush()
  }
  flush()
  return sessions
}

function computeSessionProgressionSample(
  runs: RunRecord[],
  windowSize = RECENT_WINDOW_RUNS,
): SessionProgressionSample {
  const sessions = buildProgressionSessions(runs.slice(-windowSize))
  if (sessions.length === 0) return { sessions: 0, avg_level_gained: null }
  const total = sessions.reduce((s, session) => s + session.gain, 0)
  return {
    sessions: sessions.length,
    avg_level_gained: Math.round((total / sessions.length) * 100) / 100,
  }
}

function levelProgressionSuggestions(
  sample: SessionProgressionSample,
  windowSize = RECENT_WINDOW_RUNS,
): string[] {
  if (sample.sessions < MIN_LEVEL_PROGRESSION_SESSIONS || sample.avg_level_gained === null) {
    return [
      `Progression measurement pending — ${sample.sessions}/${MIN_LEVEL_PROGRESSION_SESSIONS} session(s) of ≥${MIN_SESSION_FIGHTS} fights in the last ${windowSize} runs.`,
    ]
  }
  const out: string[] = []
  if (sample.avg_level_gained < 1) {
    out.push(
      `Characters gain only ${sample.avg_level_gained.toFixed(2)} levels/session. Consider increasing XP gains or reducing XP thresholds.`
    )
  }
  if (sample.avg_level_gained > 5) {
    out.push(
      `Characters gain ${sample.avg_level_gained.toFixed(1)} levels/session — very fast progression. Consider increasing XP thresholds.`
    )
  }
  return out
}

describe('QA Level Progression Session Sample (#1374)', () => {
  function progressionRun(opts: {
    run: string
    fights?: number
    initialLevel?: number
    finalLevel?: number
    replaced?: string | null
    characterAction?: string | null
    character?: string
    characterType?: 'fresh' | 'persistent' | null
  }): RunRecord {
    const initialLevel = opts.initialLevel ?? 10
    const fights = Array.from({ length: opts.fights ?? 1 }, () => ({
      result: 'victory' as const,
      xp: 100,
      fight_duration_ms: 5000,
    }))
    return {
      date: '2026-11-15',
      run: opts.run,
      character: opts.character ?? 'QA-PERSIST',
      fights,
      errors: [],
      initial_level: initialLevel,
      final_stats: {
        level: opts.finalLevel ?? initialLevel,
        xp: 0,
        wins: 0,
        losses: 0,
      },
      character_action: opts.characterAction ?? null,
      replaced_character: opts.replaced ?? null,
      character_type: opts.characterType ?? 'persistent',
    }
  }

  it('agrège 30 runs récents à 1 combat en sessions mesurables', () => {
    const runs = Array.from({ length: 30 }, (_, i) => {
      const session = Math.floor(i / 3)
      const isSessionEnd = i % 3 === 2
      return progressionRun({
        run: `single-${i}`,
        fights: 1,
        initialLevel: 10 + session * 2,
        finalLevel: 10 + session * 2 + (isSessionEnd ? 2 : 0),
      })
    })

    const sample = computeSessionProgressionSample(runs)
    const suggestions = levelProgressionSuggestions(sample, runs.length)

    expect(sample.sessions).toBe(10)
    expect(sample.avg_level_gained).toBe(2)
    expect(suggestions.some(s => s.includes('Progression measurement pending'))).toBe(false)
    expect(suggestions.some(s => s.includes('increase XP gains'))).toBe(false)
  })

  it('mesure le gain entre deux runs, pas seulement la somme des deltas par run', () => {
    const runs = [
      progressionRun({ run: 'r1', initialLevel: 10, finalLevel: 10 }),
      progressionRun({ run: 'r2', initialLevel: 10, finalLevel: 11 }),
      progressionRun({ run: 'r3', initialLevel: 12, finalLevel: 13 }),
    ]

    const sample = computeSessionProgressionSample(runs)

    expect(sample.sessions).toBe(1)
    expect(sample.avg_level_gained).toBe(3)
  })

  it('coupe les sessions à chaque remplacement de personnage', () => {
    const oldRuns = Array.from({ length: 3 }, (_, i) =>
      progressionRun({ run: `old-${i}`, initialLevel: 20, finalLevel: 20 })
    )
    const replacement = progressionRun({
      run: 'replacement',
      initialLevel: 1,
      finalLevel: 2,
      character: 'QA-PERSI-2',
      characterAction: 'created-after-exhausted-energy',
      replaced: 'old-character-id',
    })
    const newRuns = Array.from({ length: 3 }, (_, i) =>
      progressionRun({
        run: `new-${i}`,
        initialLevel: 1,
        finalLevel: i === 2 ? 4 : 1,
        character: 'QA-PERSI-2',
      })
    )
    const runs = [...oldRuns, replacement, ...newRuns]

    const sample = computeSessionProgressionSample(runs)

    expect(sample.sessions).toBe(2)
    expect(sample.avg_level_gained).toBe(1.5)
  })

  it('retombe en pending sous le minimum de sessions', () => {
    const runs = Array.from({ length: 6 }, (_, i) =>
      progressionRun({
        run: `few-${i}`,
        initialLevel: 10,
        finalLevel: i % 3 === 2 ? 12 : 10,
      })
    )

    const sample = computeSessionProgressionSample(runs)
    const suggestions = levelProgressionSuggestions(sample, runs.length)

    expect(sample.sessions).toBe(2)
    expect(suggestions.some(s => s.includes('2/5 session(s)'))).toBe(true)
  })

  it('déclenche l’alerte sur 5 runs à ≥3 combats avec un gain moyen < 1', () => {
    const gains = [0, 1, 0, 1, 0]
    const runs = gains.map((gain, i) =>
      progressionRun({ run: `session-${i}`, fights: 5, initialLevel: 10, finalLevel: 10 + gain })
    )

    const sample = computeSessionProgressionSample(runs)
    const suggestions = levelProgressionSuggestions(sample, runs.length)

    expect(sample.sessions).toBe(5)
    expect(sample.avg_level_gained).toBe(0.4)
    expect(
      suggestions.some(s =>
        s.includes('Characters gain only 0.40 levels/session. Consider increasing XP gains')
      )
    ).toBe(true)
  })

  it('ignore les runs hors des 30 derniers', () => {
    const oldRuns = Array.from({ length: 9 }, (_, i) =>
      progressionRun({ run: `old-${i}`, fights: 5, initialLevel: 10, finalLevel: 20 })
    )
    const recentRuns = Array.from({ length: 30 }, (_, i) =>
      progressionRun({ run: `recent-${i}`, fights: 0, initialLevel: 5, finalLevel: 5 })
    )
    const runs = [...oldRuns, ...recentRuns]

    const sample = computeSessionProgressionSample(runs)
    const suggestions = levelProgressionSuggestions(sample, 30)

    expect(sample.sessions).toBe(0)
    expect(suggestions.some(s => s.includes('increase XP gains'))).toBe(false)
    expect(suggestions.some(s => s.includes('very fast progression'))).toBe(false)
  })

  it('analyse-qa-stats.ts agrège les runs en sessions (#1374)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    expect(source).toContain('buildProgressionSessions')
    expect(source).toContain('levelProgressionSuggestions')
    expect(source).toContain('MIN_SESSION_FIGHTS')
    expect(source).toContain('MIN_LEVEL_PROGRESSION_SESSIONS')
    expect(source).toContain('computeSessionProgressionSample(recentRuns)')
    expect(source).not.toContain('if (avgLevelGained < 1 && validRuns.length >= 3)')
    expect(source).not.toContain('(r.fights?.length ?? 0) >= MIN_SESSION_FIGHTS')
  })
})

// ── XP Accounting (#1378) ──
// idle_analysis ne compte que les combats observés pendant la fenêtre du run ;
// progression_curve.total_xp est cumulatif. La différence entre deux runs d'un
// même personnage révèle tout le XP gagné hors combats enregistrés (idle/offline).
// Chaque gain est attribué au run courant, jamais au précédent.

const MIN_XP_ACCOUNTING_RUNS = 5
const XP_UNACCOUNTED_MIN_PCT = 60

interface XpAccountingCharacter {
  character: string
  runs: number
  xp_gained: number
  xp_fights: number
  xp_idle_observed: number
  xp_unaccounted: number
  unaccounted_pct: number
}

interface XpAccounting {
  runs_with_data: number
  characters: XpAccountingCharacter[]
  xp_gained: number
  xp_fights: number
  xp_idle_observed: number
  xp_unaccounted: number
  unaccounted_pct: number
}

function computeXpAccounting(runs: RunRecord[]): XpAccounting {
  const byCharacter = new Map<string, RunRecord[]>()
  for (const r of runs) {
    if (typeof r.progression_curve?.total_xp !== 'number') continue
    const character = r.character ?? 'unknown'
    const group = byCharacter.get(character)
    if (group) group.push(r)
    else byCharacter.set(character, [r])
  }

  const roundPct = (unaccounted: number, gained: number): number =>
    gained > 0 ? Math.round((unaccounted / gained) * 1000) / 10 : 0

  const characters: XpAccountingCharacter[] = []
  for (const [character, group] of byCharacter) {
    let previous: RunRecord | null = null
    let xpGained = 0
    let xpFights = 0
    let xpIdle = 0
    let xpUnaccounted = 0
    for (const current of group) {
      if (isCharacterReplacedRun(current)) {
        previous = null
        continue
      }
      if (previous === null) {
        previous = current
        continue
      }
      const delta = (current.progression_curve?.total_xp ?? 0) - (previous.progression_curve?.total_xp ?? 0)
      if (delta < 0) {
        previous = current
        continue
      }
      const fightsXp = (current.fights ?? []).reduce((s, f) => s + (typeof f.xp === 'number' ? f.xp : 0), 0)
      const idleXp = collectIdleFights([current]).reduce((s, f) => s + (typeof f.xp === 'number' ? f.xp : 0), 0)
      const explained = fightsXp + idleXp
      xpGained += delta
      xpFights += fightsXp
      xpIdle += idleXp
      xpUnaccounted += Math.max(0, delta - explained)
      previous = current
    }
    characters.push({
      character,
      runs: group.length,
      xp_gained: xpGained,
      xp_fights: xpFights,
      xp_idle_observed: xpIdle,
      xp_unaccounted: xpUnaccounted,
      unaccounted_pct: roundPct(xpUnaccounted, xpGained),
    })
  }
  characters.sort((a, b) => a.character.localeCompare(b.character))

  const totals = characters.reduce(
    (acc, c) => ({
      runs_with_data: acc.runs_with_data + c.runs,
      xp_gained: acc.xp_gained + c.xp_gained,
      xp_fights: acc.xp_fights + c.xp_fights,
      xp_idle_observed: acc.xp_idle_observed + c.xp_idle_observed,
      xp_unaccounted: acc.xp_unaccounted + c.xp_unaccounted,
    }),
    { runs_with_data: 0, xp_gained: 0, xp_fights: 0, xp_idle_observed: 0, xp_unaccounted: 0 },
  )

  return {
    ...totals,
    characters,
    unaccounted_pct: roundPct(totals.xp_unaccounted, totals.xp_gained),
  }
}

function xpAccountingSuggestions(accounting: XpAccounting): string[] {
  if (accounting.runs_with_data < MIN_XP_ACCOUNTING_RUNS) return []
  if (accounting.unaccounted_pct < XP_UNACCOUNTED_MIN_PCT) return []
  return [
    `${accounting.unaccounted_pct.toFixed(1)} % of observed XP comes from idle/offline processing not captured by the harness (${accounting.xp_unaccounted} XP on ${accounting.runs_with_data} runs) — the active loop is marginal; check the idle/offline XP curve before touching combat balance.`,
  ]
}

describe('QA XP Accounting (#1378)', () => {
  function xpRun(opts: {
    run: string
    character?: string
    totalXp?: number | null
    fights?: Array<{ xp: number | null; fight_type?: 'pvp' | 'pve' | 'boss' | 'idle' }>
    idleXp?: number[]
    replaced?: string | null
    characterAction?: string | null
  }): RunRecord {
    const fights = (opts.fights ?? []).map(f => ({
      result: 'victory' as const,
      xp: f.xp,
      fight_duration_ms: 5000,
      fight_type: f.fight_type,
    }))
    const idle_fights = (opts.idleXp ?? []).map(xp => ({
      result: 'victory' as const,
      xp,
      essence: 0,
      monster: 'GOBLIN',
    }))
    return {
      date: '2026-11-17',
      run: opts.run,
      character: opts.character ?? 'QA-PERSI-2',
      fights,
      idle_fights,
      errors: [],
      progression_curve:
        opts.totalXp === undefined || opts.totalXp === null
          ? undefined
          : { level: 1, total_xp: opts.totalXp, xp_for_next: 1000, percent: 10 },
      character_action: opts.characterAction ?? null,
      replaced_character: opts.replaced ?? null,
    }
  }

  it('comptabilise un delta normal : expliqué par les combats + idle observés', () => {
    const runs = [
      xpRun({ run: 'r1', totalXp: 1000 }),
      xpRun({
        run: 'r2',
        totalXp: 1300,
        fights: [{ xp: 100 }],
        idleXp: [50],
      }),
    ]

    const accounting = computeXpAccounting(runs)

    expect(accounting.runs_with_data).toBe(2)
    expect(accounting.xp_gained).toBe(300)
    expect(accounting.xp_fights).toBe(100)
    expect(accounting.xp_idle_observed).toBe(50)
    expect(accounting.xp_unaccounted).toBe(150)
    expect(accounting.unaccounted_pct).toBe(50)
    expect(accounting.characters).toEqual([
      {
        character: 'QA-PERSI-2',
        runs: 2,
        xp_gained: 300,
        xp_fights: 100,
        xp_idle_observed: 50,
        xp_unaccounted: 150,
        unaccounted_pct: 50,
      },
    ])
  })

  it('ignore un reset (delta < 0) et repart du run courant', () => {
    const runs = [
      xpRun({ run: 'r1', totalXp: 1000 }),
      xpRun({ run: 'r2', totalXp: 500, fights: [{ xp: 100 }] }),
      xpRun({ run: 'r3', totalXp: 900, fights: [{ xp: 100 }] }),
    ]

    const accounting = computeXpAccounting(runs)

    expect(accounting.xp_gained).toBe(400)
    expect(accounting.xp_fights).toBe(100)
    expect(accounting.xp_unaccounted).toBe(300)
    expect(accounting.unaccounted_pct).toBe(75)
  })

  it('ignore un run de remplacement de personnage et coupe la paire', () => {
    const runs = [
      xpRun({ run: 'old-1', character: 'QA-OLD', totalXp: 1000 }),
      xpRun({ run: 'old-2', character: 'QA-OLD', totalXp: 1500, fights: [{ xp: 100 }] }),
      xpRun({
        run: 'replacement',
        character: 'QA-OLD',
        totalXp: 50,
        replaced: 'old-character-id',
        characterAction: 'created-after-exhausted-energy',
      }),
      xpRun({ run: 'new-1', character: 'QA-OLD', totalXp: 300, fights: [{ xp: 100 }] }),
    ]

    const accounting = computeXpAccounting(runs)

    expect(accounting.xp_gained).toBe(500)
    expect(accounting.xp_fights).toBe(100)
    expect(accounting.xp_unaccounted).toBe(400)
  })

  it('ignore les runs sans progression_curve sans couper la paire', () => {
    const runs = [
      xpRun({ run: 'r1', totalXp: 1000 }),
      xpRun({ run: 'no-curve', totalXp: null, fights: [{ xp: 999 }] }),
      xpRun({ run: 'r3', totalXp: 1500, fights: [{ xp: 100 }] }),
    ]

    const accounting = computeXpAccounting(runs)

    expect(accounting.runs_with_data).toBe(2)
    expect(accounting.xp_gained).toBe(500)
    expect(accounting.xp_fights).toBe(100)
    expect(accounting.xp_unaccounted).toBe(400)
    expect(accounting.unaccounted_pct).toBe(80)
  })

  it('arrondit unaccounted_pct à 0,1', () => {
    const runs = [
      xpRun({ run: 'r1', totalXp: 1000 }),
      xpRun({ run: 'r2', totalXp: 1700, fights: [{ xp: 100 }] }),
    ]

    const accounting = computeXpAccounting(runs)

    expect(accounting.xp_unaccounted).toBe(600)
    expect(accounting.unaccounted_pct).toBe(85.7)
  })

  it('agrège par personnage sans mélanger les deltas', () => {
    const runs = [
      xpRun({ run: 'a1', character: 'QA-A', totalXp: 1000 }),
      xpRun({ run: 'b1', character: 'QA-B', totalXp: 2000 }),
      xpRun({ run: 'a2', character: 'QA-A', totalXp: 1200, fights: [{ xp: 200 }] }),
      xpRun({ run: 'b2', character: 'QA-B', totalXp: 2200, fights: [{ xp: 50 }] }),
    ]

    const accounting = computeXpAccounting(runs)

    expect(accounting.characters.map(c => c.character)).toEqual(['QA-A', 'QA-B'])
    expect(accounting.characters[0].xp_gained).toBe(200)
    expect(accounting.characters[0].xp_unaccounted).toBe(0)
    expect(accounting.characters[1].xp_unaccounted).toBe(150)
    expect(accounting.xp_gained).toBe(400)
    expect(accounting.xp_unaccounted).toBe(150)
  })

  it('suggère seulement au-dessus des seuils de runs et de pourcentage', () => {
    const belowRuns = computeXpAccounting([
      xpRun({ run: 'r1', totalXp: 1000 }),
      xpRun({ run: 'r2', totalXp: 5000 }),
      xpRun({ run: 'r3', totalXp: 9000 }),
      xpRun({ run: 'r4', totalXp: 13000 }),
    ])
    expect(xpAccountingSuggestions(belowRuns)).toEqual([])

    const belowPct = computeXpAccounting([
      xpRun({ run: 'r1', totalXp: 1000 }),
      xpRun({ run: 'r2', totalXp: 2000, fights: [{ xp: 500 }] }),
      xpRun({ run: 'r3', totalXp: 3000, fights: [{ xp: 500 }] }),
      xpRun({ run: 'r4', totalXp: 4000, fights: [{ xp: 500 }] }),
      xpRun({ run: 'r5', totalXp: 5000, fights: [{ xp: 500 }] }),
      xpRun({ run: 'r6', totalXp: 6000, fights: [{ xp: 500 }] }),
    ])
    expect(belowPct.unaccounted_pct).toBe(50)
    expect(xpAccountingSuggestions(belowPct)).toEqual([])

    const above = computeXpAccounting([
      xpRun({ run: 'r1', totalXp: 1000 }),
      xpRun({ run: 'r2', totalXp: 3000, fights: [{ xp: 100 }] }),
      xpRun({ run: 'r3', totalXp: 5000, fights: [{ xp: 100 }] }),
      xpRun({ run: 'r4', totalXp: 7000, fights: [{ xp: 100 }] }),
      xpRun({ run: 'r5', totalXp: 9000, fights: [{ xp: 100 }] }),
      xpRun({ run: 'r6', totalXp: 11000, fights: [{ xp: 100 }] }),
    ])
    const suggestions = xpAccountingSuggestions(above)
    expect(suggestions).toHaveLength(1)
    expect(suggestions[0]).toContain('95.0 % of observed XP comes from idle/offline processing')
    expect(suggestions[0]).toContain('(9500 XP on 6 runs)')
    expect(suggestions[0]).not.toMatch(/#\d+/)
  })

  it('analyze-qa-stats.ts expose xp_accounting sans toucher aux métriques existantes', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')

    expect(source).toContain('computeXpAccounting')
    expect(source).toContain('xpAccountingSuggestions')
    expect(source).toContain('xp_accounting')
    expect(source).toContain('MIN_XP_ACCOUNTING_RUNS')
    expect(source).toContain('XP_UNACCOUNTED_MIN_PCT')
    expect(source).toContain('XP hors combats')
    expect(source).toContain('idle_analysis: idleAnalysis')
    expect(source).toContain('progression_curve: progressionCurve')
  })
})

describe('QA Dual XP cap verdict (#2005)', () => {
  function dualRun(opts: { run: string; totalXp: number; fightXp: number | null; idleXp?: number }): QARunRecord {
    return {
      date: '2026-12-17T10:00:00.000Z',
      run: opts.run,
      character: 'QA-DUAL',
      initial_level: 10,
      final_stats: { level: 10, xp: 0, wins: 0, losses: 0 },
      fights: [{ result: 'victory', xp: opts.fightXp, fight_duration_ms: 4000 }],
      idle_fights: typeof opts.idleXp === 'number'
        ? [{ result: 'victory', xp: opts.idleXp, essence: 0, monster: 'GOBLIN' }]
        : [],
      progression_curve: { level: 10, total_xp: opts.totalXp, xp_for_next: 1000, percent: 10 },
      errors: [],
    }
  }

  function dualSeries(count: number, fightXp: number | null, idleXp = 0): QARunRecord[] {
    return Array.from({ length: count }, (_, index) =>
      dualRun({ run: `dual-${index}`, totalXp: (index + 1) * 1000, fightXp, idleXp }),
    )
  }

  it('ne déclare pas le cap franchi quand seul l’offline gonfle xp_unaccounted', () => {
    const report = analyze(dualSeries(6, 100))

    expect(report.xp_accounting.unaccounted_pct).toBeGreaterThan(60)
    expect(report.dual_xp.active_xp).toBe(500)
    expect(report.dual_xp.passive_xp).toBe(0)
    expect(report.dual_xp.ratio_breached).toBe(false)
    expect(report.dual_xp.classification).not.toBe('passive-dominant')
    expect(report.dual_xp.lifetime_idle_share_pct).toBeGreaterThan(80)
  })

  it('déclare le cap franchi sur un vrai déséquilibre observé', () => {
    const report = analyze(dualSeries(6, 100, 300))

    expect(report.dual_xp.passive_to_active_ratio).toBe(3)
    expect(report.dual_xp.ratio_breached).toBe(true)
    expect(report.dual_xp.classification).toBe('passive-dominant')
  })

  it('ne cite aucune issue fermée dans les suggestions', () => {
    const report = analyze(dualSeries(6, 100, 300))

    expect(report.suggestions.length).toBeGreaterThan(0)
    for (const suggestion of report.suggestions) {
      expect(suggestion).not.toMatch(/#1377|#1920/)
    }
  })
})

describe('QA Data Quality Phase 2.3 (#1387) — analyzer validation', () => {
  it('analyze-qa-stats.ts validates run completeness before inclusion in the analysis', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('isRunDataComplete')
    expect(source).toContain('isRunDataComplete(r) && characterBuildValid(r) !== false')
    expect(source).toContain('incomplete_runs')
    expect(source).toContain('error_patterns_distribution')
  })
})

describe('QA Data Quality Phase 3 (#1387) — Analytics Engine', () => {
  it('analyze-qa-stats.ts exposes the balance dashboard (win rates by level, loot rates, rebalance signals)', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('balance_dashboard')
    expect(source).toContain('computeLevelWinRateTrend')
    expect(source).toContain('level_win_rate_delta')
    expect(source).toContain('computeLootRates')
    expect(source).toContain('loot_rate_delta')
    expect(source).toContain('computeRebalanceSignals')
    expect(source).toContain('rebalance_signals')
  })
})

describe('QA false-signal guards (#1404)', () => {
  const LOOT_DELTA_WINDOW_RUNS = 150
  const MIN_LOOT_SAMPLE = 20

  function computeLootRatesMirror(runs: RunRecord[]): Record<string, number> {
    const counts = new Map<string, number>()
    for (const r of runs) {
      if (!r.lootbox?.opened) continue
      const key = typeof r.lootbox.rarity === 'string' ? r.lootbox.rarity.toLowerCase() : 'unknown'
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    const total = [...counts.values()].reduce((sum, n) => sum + n, 0)
    if (total === 0) return {}
    return Object.fromEntries([...counts.entries()].map(([k, v]) => [k, Math.round((v / total) * 1000) / 1000]))
  }

  function countOpenedLootboxes(runs: RunRecord[]): number {
    return runs.filter(r => r.lootbox?.opened).length
  }

  function computeLootRateDeltaMirror(runs: RunRecord[]): Record<string, number> {
    const recentWindow = runs.slice(-LOOT_DELTA_WINDOW_RUNS)
    const previousWindow = runs.slice(-2 * LOOT_DELTA_WINDOW_RUNS, -LOOT_DELTA_WINDOW_RUNS)
    if (countOpenedLootboxes(recentWindow) < MIN_LOOT_SAMPLE) return {}
    if (countOpenedLootboxes(previousWindow) < MIN_LOOT_SAMPLE) return {}
    const recent = computeLootRatesMirror(recentWindow)
    const previous = computeLootRatesMirror(previousWindow)
    if (Object.keys(previous).length === 0) return {}
    const out: Record<string, number> = {}
    for (const key of new Set([...Object.keys(recent), ...Object.keys(previous)])) {
      const delta = Math.round(((recent[key] ?? 0) - (previous[key] ?? 0)) * 1000) / 1000
      if (Math.abs(delta) > 0.001) out[key] = delta
    }
    return out
  }

  function buildLootRuns(rarityAt: (index: number) => string | null): RunRecord[] {
    return Array.from({ length: 2 * LOOT_DELTA_WINDOW_RUNS }, (_, i) => {
      const rarity = rarityAt(i)
      return {
        date: '2026-11-23',
        run: `r${i}`,
        character: 'QA',
        fights: [],
        errors: [],
        lootbox: rarity
          ? { available: true, opened: true, rarity }
          : { available: true, opened: false },
      }
    })
  }

  it('returns no loot-rate delta below the minimum sample in either window', () => {
    const runs = buildLootRuns(i => {
      if (i < 10) return 'common'
      if (i >= LOOT_DELTA_WINDOW_RUNS && i < LOOT_DELTA_WINDOW_RUNS + 7) return 'common'
      return null
    })
    expect(computeLootRateDeltaMirror(runs)).toEqual({})
  })

  it('returns a loot-rate delta once both windows reach the minimum sample', () => {
    const runs = buildLootRuns(i => {
      if (i < 10) return 'common'
      if (i < 20) return 'epic'
      if (i >= LOOT_DELTA_WINDOW_RUNS && i < 2 * LOOT_DELTA_WINDOW_RUNS) return 'common'
      return null
    })
    const delta = computeLootRateDeltaMirror(runs)
    expect(delta).not.toEqual({})
    expect(delta.common).toBeCloseTo(0.5, 3)
    expect(delta.epic).toBeCloseTo(-0.5, 3)
  })

  it('gates the monster-PvE suggestions behind !pveAnalysis.pve_shifted', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('if (!pveAnalysis.pve_shifted) {')
    expect(source).toContain('monsters may be too weak')
    expect(source).toContain('monsters may be too strong')
  })

  it('only compares loot-rate windows that reach LOOT_DELTA_WINDOW_RUNS and MIN_LOOT_SAMPLE', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('const LOOT_DELTA_WINDOW_RUNS = 150')
    expect(source).toContain('const MIN_LOOT_SAMPLE = 20')
    expect(source).toContain('runs.slice(-LOOT_DELTA_WINDOW_RUNS)')
    expect(source).toContain('runs.slice(-2 * LOOT_DELTA_WINDOW_RUNS, -LOOT_DELTA_WINDOW_RUNS)')
  })
})

describe('QA UI feature checks (arena/boss/biome)', () => {
  it('qa-bot captures arena tabs, boss selector, biome selector and idle rates', () => {
    const source = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')
    expect(source).toContain('captureUiFeatureChecks')
    expect(source).toContain('ui_feature_checks')
    expect(source).toContain("arena_tabs")
    expect(source).toContain("boss_ui")
    expect(source).toContain("biome_ui")
    expect(source).toContain("idle_rates")
    expect(source).toContain('.boss-select-card')
    expect(source).toContain('.biome-option')
    expect(source).toContain('eff-rate.eff-essence')
    expect(source).toContain('eff-rate.eff-xp')
  })

  it('qa workflow summarizes UI feature checks', () => {
    const source = readFileSync(join(process.cwd(), '.github', 'workflows', 'qa-tester.yml'), 'utf-8')
    expect(source).toContain('Summarize QA feature checks')
    expect(source).toContain('ui_feature_checks')
  })
})

describe('fleet band violations analysis (#1408)', () => {
  function makeRun(overrides: Partial<RunRecord> = {}): RunRecord {
    return {
      date: '2026-11-23T10:00:00.000Z',
      run: 'r1',
      character: 'QA-END',
      fights: [],
      errors: [],
      ...overrides,
    }
  }

  function violatingRun(date: string, run: string): RunRecord {
    return makeRun({
      date,
      run,
      fleet_member: 'QA-END',
      fights: [{ result: 'victory', xp: 10, fight_duration_ms: 1000 }],
      fleet_band_violation: { member: 'QA-END', level: 2, minLevel: 30, maxLevel: 99 },
    })
  }

  function validRun(date: string, run: string): RunRecord {
    return makeRun({
      date,
      run,
      character: 'QA-END',
      fights: [{ result: 'victory', xp: 10, fight_duration_ms: 1000 }],
    })
  }

  it('expose une violation de bande avec la suggestion consolidée', () => {
    const report = analyze([
      violatingRun('2026-11-23T10:00:00.000Z', 'run-1'),
    ] as Parameters<typeof analyze>[0])

    expect(report.fleet.runs_with_fleet).toBe(1)
    expect(report.fleet.members).toEqual({ 'QA-END': 1 })
    expect(report.fleet.fleet_band_violations).toEqual([
      {
        member: 'QA-END',
        level: 2,
        min_level: 30,
        max_level: 99,
        run: 'run-1',
        date: '2026-11-23T10:00:00.000Z',
      },
    ])
    expect(report.fleet.violations_window_days).toBe(7)
    expect(report.fleet.violations_recent_count).toBe(1)
    expect(report.suggestions).toContain(
      '⚠️ 1 violations de bande sur les 7 derniers jours (correctifs récents mergés le 11/12 — vérifier régression)'
    )
  })

  it('retourne un tableau vide et aucune suggestion sans violation', () => {
    const report = analyze([
      makeRun({ fleet_member: 'QA-FRESH', fleet_band_violation: null }),
      makeRun({ run: 'r2', fleet_member: 'QA-MID' }),
    ] as Parameters<typeof analyze>[0])

    expect(report.fleet.runs_with_fleet).toBe(2)
    expect(report.fleet.members).toEqual({ 'QA-FRESH': 1, 'QA-MID': 1 })
    expect(report.fleet.fleet_band_violations).toEqual([])
    expect(report.fleet.violations_recent_count).toBe(0)
    expect(report.suggestions.some(s => s.includes('violations de bande'))).toBe(false)
  })

  it('consolide toutes les violations récentes en une seule suggestion', () => {
    const report = analyze([
      violatingRun('2026-11-22T09:00:00.000Z', 'r3'),
      violatingRun('2026-11-23T10:00:00.000Z', 'r1'),
      violatingRun('2026-11-23T11:00:00.000Z', 'r2'),
    ] as Parameters<typeof analyze>[0])

    expect(report.fleet.fleet_band_violations).toHaveLength(3)
    expect(report.fleet.violations_recent_count).toBe(3)
    const fleetSuggestions = report.suggestions.filter(s => s.includes('violations de bande'))
    expect(fleetSuggestions).toHaveLength(1)
    expect(fleetSuggestions[0]).toBe(
      '⚠️ 3 violations de bande sur les 7 derniers jours (correctifs récents mergés le 11/12 — vérifier régression)'
    )
  })

  it('ignore les violations plus anciennes que la fenêtre de 7 jours', () => {
    const report = analyze([
      violatingRun('2026-11-24T10:00:00.000Z', 'old-1'),
      violatingRun('2026-12-01T10:00:00.000Z', 'old-2'),
      validRun('2026-12-10T10:00:00.000Z', 'valid'),
    ] as Parameters<typeof analyze>[0], '2026-12-12T00:00:00.000Z')

    expect(report.fleet.fleet_band_violations).toHaveLength(2)
    expect(report.fleet.violations_window_days).toBe(7)
    expect(report.fleet.violations_recent_count).toBe(0)
    expect(report.suggestions.some(s => s.includes('violations de bande'))).toBe(false)
  })

  it('émet une seule suggestion consolidée pour les violations dans la fenêtre', () => {
    const report = analyze([
      violatingRun('2026-11-24T10:00:00.000Z', 'old-1'),
      violatingRun('2026-12-09T10:00:00.000Z', 'recent-1'),
      violatingRun('2026-12-10T10:00:00.000Z', 'recent-2'),
      validRun('2026-12-10T12:00:00.000Z', 'valid'),
    ] as Parameters<typeof analyze>[0], '2026-12-12T00:00:00.000Z')

    expect(report.fleet.violations_recent_count).toBe(2)
    const fleetSuggestions = report.suggestions.filter(s => s.includes('violations de bande'))
    expect(fleetSuggestions).toHaveLength(1)
    expect(fleetSuggestions[0]).toBe(
      '⚠️ 2 violations de bande sur les 7 derniers jours (correctifs récents mergés le 11/12 — vérifier régression)'
    )
  })

  it('ancre la fenêtre sur last_valid_run_at, jamais sur la date du rapport', () => {
    const report = analyze([
      violatingRun('2026-12-04T10:00:00.000Z', 'edge'),
      validRun('2026-12-10T10:00:00.000Z', 'valid'),
    ] as Parameters<typeof analyze>[0], '2026-12-12T00:00:00.000Z')

    expect(report.data_freshness.last_valid_run_at).toBe('2026-12-10T10:00:00.000Z')
    expect(report.fleet.violations_recent_count).toBe(1)
  })

  it('computeFleetAnalysis expose le comptage des membres et les violations', () => {
    const fleet = computeFleetAnalysis([
      makeRun({ fleet_member: 'QA-FRESH' }),
      makeRun({ run: 'r2', fleet_member: 'QA-FRESH' }),
      makeRun({
        run: 'r3',
        fleet_member: 'QA-END',
        fleet_band_violation: { member: 'QA-END', level: 1, minLevel: 30, maxLevel: 99 },
      }),
    ] as Parameters<typeof computeFleetAnalysis>[0])

    expect(fleet.runs_with_fleet).toBe(3)
    expect(fleet.members).toEqual({ 'QA-FRESH': 2, 'QA-END': 1 })
    expect(fleet.fleet_band_violations).toHaveLength(1)
    expect(fleet.fleet_band_violations[0]).toMatchObject({
      member: 'QA-END',
      level: 1,
      min_level: 30,
      max_level: 99,
    })
  })

  it('computeAscensionAnalysis résume adoption, palier max et terminal', () => {
    const ascension = computeAscensionAnalysis([
      makeRun({ ascension_level: 0 }),
      makeRun({ run: 'r2', ascension_level: 4 }),
      makeRun({ run: 'r3', ascension_level: 10 }),
      makeRun({ run: 'r4', ascension_level: null }),
    ] as Parameters<typeof computeAscensionAnalysis>[0])

    expect(ascension).toEqual({
      runs_with_data: 3,
      ascended_runs: 2,
      terminal_runs: 1,
      max_level: 10,
      avg_level: 4.67,
    })
  })

  it('computeAscensionAnalysis retourne des zéros sans donnée', () => {
    expect(computeAscensionAnalysis([])).toEqual({
      runs_with_data: 0,
      ascended_runs: 0,
      terminal_runs: 0,
      max_level: 0,
      avg_level: 0,
    })
  })

  it('analyze expose le bloc ascension', () => {
    const report = analyze([
      makeRun({
        ascension_level: 5,
        fights: [{ result: 'victory', xp: 100, fight_duration_ms: 5000 }],
      }),
    ] as Parameters<typeof analyze>[0])

    expect(report.ascension).toMatchObject({
      runs_with_data: 1,
      ascended_runs: 1,
      max_level: 5,
    })
  })

  it('dérive la violation du niveau initial même sans flag enregistré (#1675)', () => {
    const fleet = computeFleetAnalysis([
      makeRun({ run: 'r1', fleet_member: 'QA-END', initial_level: 14, fleet_band_violation: null }),
      makeRun({ run: 'r2', fleet_member: 'QA-MID', initial_level: 20, fleet_band_violation: null }),
    ] as Parameters<typeof computeFleetAnalysis>[0])

    expect(fleet.fleet_band_violations).toEqual([
      {
        member: 'QA-END',
        level: 14,
        min_level: 30,
        max_level: 99,
        run: 'r1',
        date: '2026-11-23T10:00:00.000Z',
      },
    ])
  })
})

describe('fleet_coverage (#1431)', () => {
  function makeRun(overrides: Partial<RunRecord> = {}): RunRecord {
    return {
      date: '2026-11-23T10:00:00.000Z',
      run: 'r1',
      character: 'QA-END',
      fights: [],
      errors: [],
      ...overrides,
    }
  }

  it('reports full coverage when all 3 bands present in recent window', () => {
    const runs: RunRecord[] = [
      makeRun({ run: 'r1', fleet_member: 'QA-FRESH' }),
      makeRun({ run: 'r2', fleet_member: 'QA-MID' }),
      makeRun({ run: 'r3', fleet_member: 'QA-END' }),
    ]

    const report = analyze(runs as never)

    expect(report.fleet_coverage.window_runs).toBe(3)
    expect(report.fleet_coverage.members).toEqual({ 'QA-FRESH': 1, 'QA-MID': 1, 'QA-END': 1 })
    expect(report.fleet_coverage.missing_members).toEqual([])
    expect(report.issues.some(i => i.includes('Fleet coverage'))).toBe(false)
  })

  it('reports missing band in recent window', () => {
    const runs: RunRecord[] = [
      makeRun({ run: 'r1', fleet_member: 'QA-FRESH' }),
      makeRun({ run: 'r2', fleet_member: 'QA-END' }),
    ]

    const report = analyze(runs as never)

    expect(report.fleet_coverage.missing_members).toEqual(['QA-MID'])
    expect(report.issues.some(i => i.includes('Fleet coverage') && i.includes('QA-MID'))).toBe(true)
  })

  it('reports all bands missing when window has no fleet_member', () => {
    const runs: RunRecord[] = [
      makeRun({ run: 'r1', fleet_member: null }),
    ]

    const report = analyze(runs as never)

    expect(report.fleet_coverage.missing_members).toEqual(['QA-FRESH', 'QA-MID', 'QA-END'])
    expect(report.issues.some(i => i.includes('Fleet coverage'))).toBe(true)
  })
})


// ── #1432 QA data contract : character_build_valid + invalid_build_runs ──

function makeCompleteRun(luck: number, name = 'X'): QARunRecord {
  return {
    run: 'r',
    character: name,
    timestamp: '2026-11-29T00:00:00Z',
    initial_level: 5,
    initial_stats: { luck },
    final_stats: { level: 5, xp: 0, wins: 0, losses: 0 },
    fights: [{ result: 'victory', xp: 1, fight_duration_ms: 1000 }],
    errors: [],
  } as unknown as QARunRecord
}

describe('character_build_valid (#1432)', () => {
  const cap = getLuckAllocationCap()

  it('false si luck > cap', () => {
    expect(characterBuildValid(makeCompleteRun(cap + 1))).toBe(false)
  })

  it('true si luck <= cap', () => {
    expect(characterBuildValid(makeCompleteRun(cap))).toBe(true)
    expect(characterBuildValid(makeCompleteRun(cap - 1))).toBe(true)
    expect(characterBuildValid(makeCompleteRun(0))).toBe(true)
  })

  it('null si données manquantes (non exclu)', () => {
    expect(characterBuildValid(null)).toBeNull()
    expect(characterBuildValid(undefined)).toBeNull()
    expect(characterBuildValid({ ...makeCompleteRun(cap), initial_stats: null } as unknown as QARunRecord)).toBeNull()
    expect(characterBuildValid({ ...makeCompleteRun(cap), initial_stats: {} } as unknown as QARunRecord)).toBeNull()
    const noLuck = { ...makeCompleteRun(cap), initial_stats: { strength: 10 } } as unknown as QARunRecord
    expect(characterBuildValid(noLuck)).toBeNull()
  })

  it('analyze compte invalid_build_runs et exclut ces runs des signaux balance', () => {
    const report = analyze([makeCompleteRun(cap, 'ok'), makeCompleteRun(cap + 1, 'broken'), makeCompleteRun(cap + 5, 'broken2')])
    expect(report.invalid_build_runs).toBe(2)
    expect(report.total_runs).toBe(3)
  })

  it('un run sans luck (null) n est PAS compté invalid_build_runs', () => {
    const noLuck = { ...makeCompleteRun(cap), initial_stats: {} } as unknown as QARunRecord
    const report = analyze([makeCompleteRun(cap, 'ok'), noLuck])
    expect(report.invalid_build_runs).toBe(0)
  })
})

describe('comeback_analysis (#1463)', () => {
  const baseRun = (overrides: Record<string, unknown> = {}): QARunRecord => ({
    run: 'r1',
    character: 'QA-FRESH',
    date: '2026-10-30T10:00:00.000Z',
    initial_level: 5,
    initial_essence: 100,
    final_essence: 110,
    final_stats: { level: 5, xp: 0, wins: 0, losses: 1 },
    fights: [{ result: 'defeat', xp: 25, fight_duration_ms: 1000 }],
    errors: [],
    ...overrides,
  } as unknown as QARunRecord)

  it('retrocompat: stats sans comeback => runs_with_data 0 et taux null', () => {
    const report = analyze([baseRun(), baseRun({ run: 'r2' }), baseRun({ run: 'r3' })])
    expect(report.comeback_analysis).toEqual({
      runs_with_data: 0,
      runs_with_defeats: 0,
      avg_second_wind_per_defeat: null,
      quest_trigger_rate: null,
      quest_claim_rate: null,
      avg_essence_gained_per_run: null,
    })
  })

  it('ignore runs sans données comeback et ne conclut pas sous 3 runs', () => {
    const report = analyze([
      baseRun({ comeback: { second_wind_essence: 5, recovery_quest_active: false, recovery_claimed: null } }),
      baseRun({ run: 'r2', comeback: { second_wind_essence: 10, recovery_quest_active: true, recovery_claimed: null } }),
      baseRun({ run: 'r3' }),
    ])
    expect(report.comeback_analysis.runs_with_data).toBe(2)
    expect(report.comeback_analysis.avg_second_wind_per_defeat).toBeNull()
    expect(report.comeback_analysis.quest_trigger_rate).toBeNull()
    expect(report.comeback_analysis.quest_claim_rate).toBeNull()
    expect(report.comeback_analysis.avg_essence_gained_per_run).toBeNull()
  })

  it('calcule les métriques sur la fenêtre récente avec >= 3 runs observés', () => {
    const report = analyze([
      baseRun({
        run: 'r1',
        initial_essence: 100,
        final_essence: 115,
        fights: [{ result: 'defeat', xp: 25, fight_duration_ms: 1000 }, { result: 'victory', xp: 100, fight_duration_ms: 1000 }],
        comeback: { second_wind_essence: 5, recovery_quest_active: false, recovery_claimed: false },
      }),
      baseRun({
        run: 'r2',
        initial_essence: 100,
        final_essence: 120,
        fights: [{ result: 'defeat', xp: 25, fight_duration_ms: 1000 }],
        comeback: { second_wind_essence: 10, recovery_quest_active: true, recovery_claimed: false },
      }),
      baseRun({
        run: 'r3',
        initial_essence: 100,
        final_essence: 140,
        fights: [{ result: 'defeat', xp: 25, fight_duration_ms: 1000 }, { result: 'defeat', xp: 25, fight_duration_ms: 1000 }],
        comeback: { second_wind_essence: 15, recovery_quest_active: true, recovery_claimed: true },
      }),
    ])

    expect(report.comeback_analysis.runs_with_data).toBe(3)
    expect(report.comeback_analysis.runs_with_defeats).toBe(3)
    expect(report.comeback_analysis.avg_second_wind_per_defeat).toBe(10)
    expect(report.comeback_analysis.quest_trigger_rate).toBeCloseTo(2 / 3, 3)
    expect(report.comeback_analysis.quest_claim_rate).toBeCloseTo(1 / 3, 3)
    expect(report.comeback_analysis.avg_essence_gained_per_run).toBe(25)
  })

  it('ne compte pas quest_claim_rate quand recovery_claimed est inconnu', () => {
    const report = analyze([
      baseRun({ run: 'r1', comeback: { second_wind_essence: 5, recovery_quest_active: true, recovery_claimed: null } }),
      baseRun({ run: 'r2', comeback: { second_wind_essence: 10, recovery_quest_active: true, recovery_claimed: null } }),
      baseRun({ run: 'r3', comeback: { second_wind_essence: 15, recovery_quest_active: false, recovery_claimed: null } }),
    ])
    expect(report.comeback_analysis.runs_with_data).toBe(3)
    expect(report.comeback_analysis.quest_trigger_rate).toBeCloseTo(2 / 3, 3)
    expect(report.comeback_analysis.quest_claim_rate).toBeNull()
  })
})

describe('QA Eclipse Gateway (#1467)', () => {
  const NOW = new Date('2026-12-03T12:00:00Z')

  function makeRun(overrides: Partial<RunRecord> = {}): RunRecord {
    return {
      date: '2026-12-03T10:00:00Z',
      run: 'r1',
      character: 'QA-PERSIST',
      initial_level: 60,
      final_stats: { level: 60, xp: 0, wins: 0, losses: 0 },
      fights: [],
      errors: [],
      ...overrides,
    }
  }

  it('fenêtre récente avec kills → compteurs positifs et stale false', () => {
    const runs: RunRecord[] = [
      makeRun({
        date: '2026-12-01T10:00:00Z',
        run: 'r1',
        ui_feature_checks: {
          biome_ui: {
            visible: true,
            options: [
              { name: 'Frostpeak', locked: false, selected: true },
              { name: 'Eclipse', locked: false, selected: false },
            ],
          },
        },
        fights: [
          { result: 'victory', xp: 500, fight_duration_ms: 25000, fight_type: 'boss', monster_name: 'ECLIPSE WARDEN' },
        ],
      }),
      makeRun({
        date: '2026-12-02T10:00:00Z',
        run: 'r2',
        ui_feature_checks: {
          biome_ui: {
            visible: true,
            options: [{ name: 'Eclipse', locked: true, selected: false }],
          },
        },
        fights: [
          { result: 'defeat', xp: 0, fight_duration_ms: 25000, fight_type: 'boss', monster_name: 'ECLIPSE WARDEN' },
        ],
      }),
    ]

    const report = analyze(runs as unknown as Parameters<typeof analyze>[0], NOW)
    expect(report.pve_analysis).not.toBeNull()
    expect(report.pve_analysis?.eclipse_unlocked_runs).toBe(1)
    expect(report.pve_analysis?.eclipse_warden_kills).toBe(1)
    expect(report.pve_analysis?.eclipse_last_kill_at).toBe('2026-12-01T10:00:00.000Z')
    expect(report.pve_analysis?.eclipse_data_stale).toBe(false)
  })

  it('données anciennes → stale true et aucune conclusion de balance', () => {
    const runs: RunRecord[] = [
      makeRun({
        date: '2026-11-10T10:00:00Z',
        run: 'r-old',
        fights: [
          { result: 'victory', xp: 400, fight_duration_ms: 25000, fight_type: 'boss', monster_name: 'ECLIPSE WARDEN' },
        ],
      }),
    ]

    const report = analyze(runs as unknown as Parameters<typeof analyze>[0], NOW)
    expect(report.pve_analysis?.eclipse_warden_kills).toBe(1)
    expect(report.pve_analysis?.eclipse_last_kill_at).toBe('2026-11-10T10:00:00.000Z')
    expect(report.pve_analysis?.eclipse_data_stale).toBe(true)
    expect(report.suggestions.join(' ')).not.toMatch(/eclipse/i)
    expect(report.issues.join(' ')).not.toMatch(/eclipse/i)
  })

  it('absence de données → compteurs à 0, pas de crash', () => {
    const report = analyze([
      makeRun({
        fights: [{ result: 'defeat', xp: 0, fight_duration_ms: 3000, fight_type: 'boss', monster_name: 'VOID TITAN' }],
      }),
    ] as unknown as Parameters<typeof analyze>[0], NOW)

    expect(report.pve_analysis).not.toBeNull()
    expect(report.pve_analysis?.eclipse_unlocked_runs).toBe(0)
    expect(report.pve_analysis?.eclipse_warden_kills).toBe(0)
    expect(report.pve_analysis?.eclipse_last_kill_at).toBeNull()
    expect(report.pve_analysis?.eclipse_data_stale).toBe(false)
  })

  it('expose les champs Eclipse et la ligne console dans le rapport', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('eclipse_unlocked_runs')
    expect(source).toContain('eclipse_warden_kills')
    expect(source).toContain('eclipse_last_kill_at')
    expect(source).toContain('eclipse_data_stale')
    expect(source).toContain('Eclipse last:')
  })
})

describe('QA Data Quality block (#1477)', () => {
  function makeDataQualityRun(overrides: Partial<QARunRecord> = {}): QARunRecord {
    return {
      run: 'dq-run',
      character: 'QA-DQ',
      timestamp: '2026-12-03T00:00:00Z',
      date: '2026-12-03T00:00:00Z',
      initial_level: 5,
      initial_stats: { luck: 0, str: 10, dex: 10, int: 10, vit: 10 },
      final_stats: { level: 5, xp: 0, wins: 1, losses: 0 },
      fights: [{ result: 'victory', xp: 10, fight_duration_ms: 1000 }],
      errors: [],
      ...overrides,
    } as unknown as QARunRecord
  }

  it('ajoute data_quality avec error_runs par catégorie et confidence par métrique', () => {
    const report = analyze([
      makeDataQualityRun({
        run: 'ok',
        fights: [
          { result: 'victory', xp: 10, fight_duration_ms: 1000, fight_type: 'pvp' },
          { result: 'defeat', xp: 5, fight_duration_ms: 1000, fight_type: 'pve' },
          { result: 'victory', xp: 8, fight_duration_ms: 1000, fight_type: 'boss', monster_name: 'VOID TITAN' },
        ],
      }),
      makeDataQualityRun({
        run: 'timeout',
        fights: [],
        errors: ['Request timed out after 30000ms'],
      }),
      makeDataQualityRun({
        run: 'selector',
        fights: [],
        errors: ['locator.click: selector ".shop" not found'],
      }),
      makeDataQualityRun({
        run: 'navigation',
        fights: [],
        errors: ['net::ERR_CONNECTION_REFUSED during navigation'],
      }),
    ])

    expect(report.data_quality.error_runs.total).toBe(3)
    expect(report.data_quality.error_runs.by_category.timeout).toBe(1)
    expect(report.data_quality.error_runs.by_category.selector_miss).toBe(1)
    expect(report.data_quality.error_runs.by_category.navigation).toBe(1)
    expect(report.data_quality.confidence.win_rate.n).toBe(3)
    expect(report.data_quality.confidence.boss_win_rate.n).toBe(1)
    expect(report.data_quality.confidence.pve_win_rate.n).toBe(1)
    expect(report.data_quality.confidence.win_rate).toHaveProperty('value')
    expect(report.data_quality.confidence.win_rate).toHaveProperty('confidence')
  })

  it('marque boss_win_rate low quand la fenêtre est stale et la donnée boss ancienne', () => {
    const runs: QARunRecord[] = []
    runs.push(makeDataQualityRun({
      run: 'boss-old',
      date: '2026-01-01T00:00:00Z',
      fights: [{ result: 'defeat', xp: 0, fight_duration_ms: 1000, fight_type: 'boss', monster_name: 'VOID TITAN' }],
    }))
    for (let i = 0; i < 10; i++) {
      runs.push(makeDataQualityRun({
        run: `empty-${i}`,
        date: `2026-12-03T00:${String(i).padStart(2, '0')}:00Z`,
        fights: [],
        errors: [],
      }))
    }

    const report = analyze(runs)

    expect(report.data_freshness.stale).toBe(true)
    expect(report.data_quality.confidence.boss_win_rate.value).toBe(0)
    expect(report.data_quality.confidence.boss_win_rate.n).toBe(1)
    expect(report.data_quality.confidence.boss_win_rate.confidence).toContain('low')
    expect(report.data_quality.confidence.boss_win_rate.confidence).toMatch(/stale|wks since last fresh|n=1/)
  })
})

describe('QA Data Freshness Age Guard (#1914)', () => {
  const NOW = new Date('2026-12-14T08:20:57Z')

  function validRunAt(hoursAgo: number, run: string): QARunRecord {
    return {
      date: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(),
      run,
      character: 'QA-PERSI-8',
      initial_level: 8,
      initial_stats: { luck: 0, str: 10, dex: 10, int: 10, vit: 10 },
      final_stats: { level: 8, xp: 0, wins: 1, losses: 0 },
      fights: [{ result: 'victory', xp: 100, fight_duration_ms: 5000 }],
      errors: [],
    } as unknown as QARunRecord
  }

  function errorRunAt(hoursAgo: number, run: string): QARunRecord {
    return {
      date: new Date(NOW.getTime() - hoursAgo * 3_600_000).toISOString(),
      run,
      character: 'QA-PERSI-8',
      fights: [],
      errors: ['PLAYWRIGHT_TIMEOUT: waiting for combat result'],
    } as unknown as QARunRecord
  }

  it('run valide daté de now - 4 h : age_hours ≈ 4 et stale false', () => {
    const freshness = computeDataFreshness([validRunAt(4, 'fresh')], NOW)
    expect(freshness.age_hours).toBeCloseTo(4, 1)
    expect(freshness.stale).toBe(false)
    expect(freshness.last_valid_run_at).not.toBeNull()
  })

  it('run valide daté de now - 72 h : age_hours > 48 et stale true', () => {
    const freshness = computeDataFreshness([validRunAt(72, 'frozen')], NOW)
    expect(freshness.age_hours).toBeGreaterThan(48)
    expect(freshness.stale).toBe(true)
  })

  it('aucun run valide : age_hours null et stale déterminé par les runs traînants', () => {
    const runs = Array.from({ length: 9 }, (_, i) => errorRunAt(9 - i, `err-${i}`))
    const freshness = computeDataFreshness(runs, NOW)
    expect(freshness.last_valid_run_at).toBeNull()
    expect(freshness.age_hours).toBeNull()
    expect(freshness.trailing_error_runs).toBe(9)
    expect(freshness.stale).toBe(false)
  })

  it('garde-fou existant conservé : 10 runs d erreur traînants → stale true', () => {
    const runs = Array.from({ length: 10 }, (_, i) => errorRunAt(10 - i, `err-${i}`))
    const freshness = computeDataFreshness(runs, NOW)
    expect(freshness.trailing_error_runs).toBe(10)
    expect(freshness.stale).toBe(true)
  })

  it('un run valide récent masque le trou : stale false même après des erreurs anciennes', () => {
    const runs = [errorRunAt(80, 'old-err'), validRunAt(2, 'fresh')]
    const freshness = computeDataFreshness(runs, NOW)
    expect(freshness.trailing_error_runs).toBe(0)
    expect(freshness.age_hours).toBeCloseTo(2, 1)
    expect(freshness.stale).toBe(false)
  })

  it('analyze propage now à data_freshness et bascule la confiance en low sur données gelées', () => {
    const report = analyze([validRunAt(96, 'frozen')], NOW)
    expect(report.data_freshness.stale).toBe(true)
    expect(report.data_freshness.age_hours).toBeGreaterThan(48)
    expect(report.data_quality.confidence.win_rate.confidence).toContain('stale')
  })

  it('expose le seuil 48 h et l âge dans le log d alerte du script', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'analyze-qa-stats.ts'), 'utf-8')
    expect(source).toContain('const FRESHNESS_STALE_HOURS = 48')
    expect(source).toContain('age_hours')
    expect(source).toContain('age_hours > FRESHNESS_STALE_HOURS')
  })
})

describe('level win rate attribué au niveau du combat (#2015)', () => {
  function levelRun(overrides: Record<string, unknown> = {}): QARunRecord {
    return {
      date: '2026-12-17T10:00:00.000Z',
      run: 'r1',
      character: 'QA-FRESH',
      initial_level: 1,
      final_stats: { level: 2, xp: 0, wins: 1, losses: 1 },
      fights: [
        { result: 'victory', xp: 10, fight_duration_ms: 1000, level_before_fight: 1 },
        { result: 'defeat', xp: 0, fight_duration_ms: 1000, level_before_fight: 2 },
      ],
      errors: [],
      ...overrides,
    } as unknown as QARunRecord
  }

  it('range chaque combat sous son niveau au moment du combat, jamais sous le niveau final', () => {
    const report = analyze([levelRun()])

    expect(report.balance_dashboard.level_win_rate_trend).toEqual([
      { level: 1, win_rate: 1, fights: 1, wins: 1 },
      { level: 2, win_rate: 0, fights: 1, wins: 0 },
    ])
  })

  it('un run historique sans level_before_fight tombe dans le bucket initial_level', () => {
    const report = analyze([
      levelRun({
        fights: [
          { result: 'victory', xp: 10, fight_duration_ms: 1000 },
          { result: 'defeat', xp: 0, fight_duration_ms: 1000 },
        ],
      }),
    ])

    expect(report.balance_dashboard.level_win_rate_trend).toEqual([
      { level: 1, win_rate: 0.5, fights: 2, wins: 1 },
    ])
  })

  it('documente la source du niveau dans le rapport', () => {
    const report = analyze([levelRun()])

    expect(report.balance_dashboard.level_win_rate_source).toEqual({
      field: 'level_before_fight',
      fallback: 'initial_level',
      excluded: 'final_stats.level',
    })
  })

  it('aucun rebalance_signal n est dérivé de final_stats.level', () => {
    const previousWindow = Array.from({ length: 30 }, (_, i) =>
      levelRun({
        run: `prev-${i}`,
        final_stats: { level: 1, xp: 0, wins: 1, losses: 0 },
        fights: [{ result: 'victory', xp: 10, fight_duration_ms: 1000, level_before_fight: 1 }],
      }),
    )
    const recentWindow = Array.from({ length: 30 }, (_, i) =>
      levelRun({
        run: `recent-${i}`,
        final_stats: { level: 9, xp: 0, wins: 0, losses: 1 },
        fights: [{ result: 'defeat', xp: 0, fight_duration_ms: 1000, level_before_fight: 1 }],
      }),
    )

    const report = analyze([...previousWindow, ...recentWindow])
    const winRateSignals = report.balance_dashboard.rebalance_signals.filter(s => s.type === 'win_rate_drop')

    expect(winRateSignals).toHaveLength(1)
    expect(winRateSignals[0].detail).toContain('level 1')
    expect(report.balance_dashboard.rebalance_signals.every(s => !s.detail.includes('level 9'))).toBe(true)
  })
})

describe('XP réelle des combats rapides + exclusion des combats non notés (#2018)', () => {
  function trendRun(overrides: Record<string, unknown> = {}): QARunRecord {
    return {
      date: '2026-12-18T10:00:00.000Z',
      run: 'r',
      character: 'QA-FRESH',
      initial_level: 4,
      final_stats: { level: 4, xp: 0, wins: null, losses: null },
      fights: [],
      errors: [],
      ...overrides,
    } as unknown as QARunRecord
  }

  const trainingFight: FightRecord = {
    result: 'victory',
    xp: null,
    fight_duration_ms: 1100,
    fight_type: 'pvp',
    monster_name: null,
    essence_gained: 0,
  }

  describe('isNonRatedFight', () => {
    const nonRated = (overrides: Partial<FightRecord> = {}): boolean =>
      isNonRatedFight({ ...trainingFight, ...overrides })

    it('reconnaît la signature du training bot : PvP, victoire, xp null, 1,1 s, essence 0', () => {
      expect(nonRated()).toBe(true)
      expect(nonRated({ essence_gained: null })).toBe(true)
    })

    it('ne classe pas un combat rapide qui a capturé son XP', () => {
      expect(nonRated({ xp: 120 })).toBe(false)
    })

    it('ne classe pas un combat rapide qui a rapporté de l essence', () => {
      expect(nonRated({ essence_gained: 3 })).toBe(false)
    })

    it('ne classe pas un combat lent sans XP capturée', () => {
      expect(nonRated({ fight_duration_ms: 5000 })).toBe(false)
    })

    it('ne classe pas une défaite rapide sans XP', () => {
      expect(nonRated({ result: 'defeat' })).toBe(false)
    })

    it('ne classe pas un combat PvE ou boss', () => {
      expect(nonRated({ fight_type: 'pve' })).toBe(false)
      expect(nonRated({ fight_type: 'boss' })).toBe(false)
    })
  })

  it('exclut le combat training des tendances et attribue le delta de barre au combat xp null', () => {
    const report = analyze([
      trendRun({
        run: 'training',
        fights: [trainingFight],
        initial_xp: { current: 100, max: 700 },
        final_stats: { level: 4, xp: 220, wins: null, losses: null },
      }),
      trendRun({
        run: 'real-defeat',
        fights: [{ result: 'defeat', xp: 25, fight_duration_ms: 5000, fight_type: 'pvp', monster_name: null }],
      }),
      trendRun({
        run: 'xp-null-fallback',
        initial_xp: { current: 500, max: 700 },
        final_stats: { level: 4, xp: 620, wins: null, losses: null },
        fights: [
          { result: 'victory', xp: null, fight_duration_ms: 4000, fight_type: 'pvp', monster_name: null, essence_gained: 5 },
        ],
      }),
    ])

    const last3 = report.trends.find(t => t.label === 'last_3')
    expect(last3).toBeDefined()
    expect(last3!.fights_count).toBe(3)
    expect(last3!.non_rated_fights).toBe(1)
    expect(last3!.win_rate).toBe(0.5)
    expect(last3!.avg_xp_per_fight).toBe(72.5)
    expect(last3!.xp_capture_fallback_runs).toBe(1)
    expect(last3!.avg_duration_ms).toBe(4500)
  })

  it('ajoute la barre maximale quand le niveau a monté pendant le combat', () => {
    const report = analyze([
      trendRun({
        run: 'level-up',
        initial_level: 4,
        initial_xp: { current: 680, max: 700 },
        final_stats: { level: 5, xp: 20, wins: null, losses: null },
        fights: [
          { result: 'victory', xp: null, fight_duration_ms: 4000, fight_type: 'pvp', monster_name: null, essence_gained: 5 },
        ],
      }),
    ])

    const allTime = report.trends.find(t => t.label === 'all_time')
    expect(allTime).toBeDefined()
    expect(allTime!.xp_capture_fallback_runs).toBe(1)
    expect(allTime!.avg_xp_per_fight).toBe(40)
  })

  it('expose les combats non notés dans le rapport agrégé (total + part)', () => {
    const report = analyze([
      trendRun({ run: 'training', fights: [trainingFight] }),
      trendRun({
        run: 'real',
        fights: [{ result: 'victory', xp: 120, fight_duration_ms: 5000, fight_type: 'pvp', monster_name: null }],
      }),
      trendRun({
        run: 'real-2',
        fights: [{ result: 'defeat', xp: 25, fight_duration_ms: 6000, fight_type: 'pvp', monster_name: null }],
      }),
    ])

    expect(report.non_rated_fights.total).toBe(1)
    expect(report.non_rated_fights.share).toBe(0.333)
  })
})

describe('tag training explicite (#2028)', () => {
  function run(overrides: Record<string, unknown> = {}): QARunRecord {
    return {
      date: '2026-12-18T10:00:00.000Z',
      run: 'r',
      character: 'QA-FRESH',
      initial_level: 4,
      final_stats: { level: 4, xp: 0, wins: null, losses: null },
      fights: [],
      errors: [],
      ...overrides,
    } as unknown as QARunRecord
  }

  const trainingFight: FightRecord = {
    result: 'victory',
    xp: null,
    fight_duration_ms: 1100,
    fight_type: 'pvp',
    monster_name: null,
    essence_gained: 0,
    training: true,
  }

  it('le tag training prime sur l heuristique : XP, essence, durée et défaite ne le réhabilitent pas', () => {
    expect(isNonRatedFight(trainingFight)).toBe(true)
    expect(isNonRatedFight({ ...trainingFight, xp: 180, essence_gained: 5, fight_duration_ms: 9000 })).toBe(true)
    expect(isNonRatedFight({ ...trainingFight, result: 'defeat' })).toBe(true)
  })

  it('garde l heuristique pour les anciens stats sans tag', () => {
    const legacy = { ...trainingFight, training: undefined }
    expect(isNonRatedFight(legacy)).toBe(true)
    expect(isNonRatedFight({ ...legacy, xp: 120 })).toBe(false)
  })

  it('attribue l XP du training au résumé dédié sans la compter dans les tendances', () => {
    const report = analyze([
      run({
        run: 'training',
        fights: [trainingFight],
        initial_xp: { current: 100, max: 700 },
        final_stats: { level: 4, xp: 220, wins: null, losses: null },
      }),
    ])

    expect(report.non_rated_fights.total).toBe(1)
    expect(report.non_rated_fights.training_total).toBe(1)
    expect(report.non_rated_fights.training_xp).toBe(120)
    const allTime = report.trends.find(t => t.label === 'all_time')
    expect(allTime).toBeDefined()
    expect(allTime!.non_rated_fights).toBe(1)
    expect(allTime!.avg_xp_per_fight).toBe(0)
    expect(allTime!.xp_capture_fallback_runs).toBe(0)
  })

  it('utilise l XP capturée du training quand elle existe', () => {
    const report = analyze([
      run({ run: 'training', fights: [{ ...trainingFight, xp: 90 }] }),
    ])

    expect(report.non_rated_fights.training_xp).toBe(90)
  })

  it('retire l XP idle observée du delta de barre attribué au training', () => {
    const report = analyze([
      run({
        run: 'training-idle',
        fights: [trainingFight],
        initial_xp: { current: 100, max: 700 },
        final_stats: { level: 4, xp: 300, wins: null, losses: null },
        idle_fights: [{ result: 'victory', xp: 80, essence: 1, monster: 'wraith' }],
      }),
    ])

    expect(report.non_rated_fights.training_xp).toBe(120)
  })

  it('n attribue pas de delta de barre quand le training n est pas le seul combat du run', () => {
    const report = analyze([
      run({
        run: 'mixed',
        fights: [
          trainingFight,
          { result: 'victory', xp: 60, fight_duration_ms: 5000, fight_type: 'pvp', monster_name: null, essence_gained: 4 },
        ],
        initial_xp: { current: 100, max: 700 },
        final_stats: { level: 4, xp: 300, wins: null, losses: null },
      }),
    ])

    expect(report.non_rated_fights.training_total).toBe(1)
    expect(report.non_rated_fights.training_xp).toBe(0)
  })
})

describe('QA bot training tag contract (#2028)', () => {
  const qaBotSource = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')

  it('importe le helper et tague le combat PvP du training bot', () => {
    expect(qaBotSource).toContain('isTrainingOpponentName')
    expect(qaBotSource).toMatch(/const isTrainingFight = [^\n]*isTrainingOpponentName\(/)
    expect(qaBotSource).toContain('training: true')
  })

  it('capture le nom de l adversaire PvP pendant le combat puis sur l écran de résultat', () => {
    expect(qaBotSource).toMatch(/opponentName = await captureMonsterNameDuringCombat\(page\)/)
    expect(qaBotSource).toMatch(/opponentName = resultOpponentName/)
  })
})
