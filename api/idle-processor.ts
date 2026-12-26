import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { IncomingMessage, ServerResponse } from 'http'

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface CompanionState {
  id?: string
  xp?: number
  level?: number
  journal?: Array<{ day: string; kind: 'return' | 'bored' | 'evolved'; text: string }>
  pity?: number
}

interface Character {
  id?: string
  name?: string
  level: number
  hp: number
  maxHp: number
  strength: number
  vitality: number
  dexterity: number
  luck: number
  intelligence: number
  focus: number
  experience: number
  statPoints: number
  autoMode?: boolean
  isBot?: boolean
  equippedItems?: Record<string, string | null>
  idleStreak?: number
  idleMaxStreak?: number
  idleTotalKills?: number
  idleTotalXp?: number
  essence?: number
  lastIdleCheck?: number
  lastActive?: number
  lastDailyEssenceClaim?: string | null
  idleBoostUntil?: string | null
  idleBoostMult?: number
  fightHistory?: Array<{ date: number; won: boolean; xpGained?: number }>
  companion?: CompanionState
}

// ─────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────

const BASE_VALUE = 10
const POINTS_PER_LEVEL = 1
const HP_PER_LEVEL = 20

const MIN_INTERVAL = 4500
const BASE_INTERVAL = 12000
const SPEED_FACTOR = 0.015
const POWER_RATIO_FACTOR = 0.3
const MAX_POWER_RATIO = 2.5
const XP_BONUS_RATIO = 0.2
const STREAK_BONUS_PER_STEP = 0.01
const STREAK_BONUS_CAP = 0.25
export const ESSENCE_BASE_RATE = 1.50
const ESSENCE_LOSS_RATIO = 0.3
export const ESSENCE_LEVEL_SCALE = 0.10
export const IDLE_MONSTER_POWER_MULT = 1.1
export const ESSENCE_EARLY_GAME_MAX_LEVEL = 5
export const ESSENCE_EARLY_GAME_MULT = 2
export const DAILY_LOGIN_ESSENCE = 10
const DAILY_RESET_TIMEZONE = 'Europe/Paris'
// Offline (cron-processed) essence earns a fraction of the watching rate —
// watching the Idle Runner stays the best income, AFK nights stay modest.
export const OFFLINE_ESSENCE_MODIFIER = 0.15

export const DUAL_PASSIVE_XP_MULTIPLIER = 0.3
export const DUAL_SYNERGY_PER_ACTIVE_FIGHT = 0.05
export const DUAL_SYNERGY_BONUS = 0.2
export const DUAL_SYNERGY_FIGHTS_CAP = 4
export const DUAL_MAX_PASSIVE_RATIO = 2

export interface DualActiveContext {
  recentActiveFights: number
  activeWinStreak: number
  activeXpReference: number
}

// Aligned with src/config idleConfig.ts (XP_MODIFIER) and src/utils/xpUtils.ts (EARLY_SHIFT)
// NOTE: these MUST stay in sync with the client — when the client curve changes,
// update xpCurveSync.test.ts to catch drift.
export const EARLY_SHIFT = 0
export const IDLE_MODIFIER = 0.5
export const OFFLINE_XP_MODIFIER = 0.5
export const MAX_OFFLINE_HOURS = 8
export const OFFLINE_FIGHTS_PER_DAY = 120
export const IDLE_SWEEP_WINDOW_MS = 12 * 60 * 1000
const MAX_IDLE_FIGHTS = 50
const DAY_MS = 24 * 60 * 60 * 1000
const MONSTER_IDS = ['GOBLIN', 'OGRE', 'WRAITH', 'SLIME', 'SKELETON', 'BAT', 'SPIDER', 'CRYSTAL_STAG', 'VOID_MANTIS']

interface MonsterDef {
  id: string
  name: string
  statMultiplier: number
  baseStats: { strength: number; vitality: number; dexterity: number; luck: number; intelligence: number; focus: number }
}

const MONSTER_DEFS: Record<string, MonsterDef> = {
  GOBLIN: { id: 'GOBLIN', name: 'Goblin', statMultiplier: 1.0, baseStats: { strength: 6, vitality: 4, dexterity: 5, luck: 3, intelligence: 2, focus: 3 } },
  OGRE: { id: 'OGRE', name: 'Ogre', statMultiplier: 1.3, baseStats: { strength: 10, vitality: 8, dexterity: 2, luck: 2, intelligence: 1, focus: 2 } },
  WRAITH: { id: 'WRAITH', name: 'Wraith', statMultiplier: 1.2, baseStats: { strength: 4, vitality: 3, dexterity: 7, luck: 5, intelligence: 6, focus: 5 } },
  SLIME: { id: 'SLIME', name: 'Slime', statMultiplier: 0.8, baseStats: { strength: 3, vitality: 6, dexterity: 2, luck: 1, intelligence: 1, focus: 1 } },
  SKELETON: { id: 'SKELETON', name: 'Skeleton', statMultiplier: 1.1, baseStats: { strength: 7, vitality: 5, dexterity: 4, luck: 2, intelligence: 3, focus: 4 } },
  BAT: { id: 'BAT', name: 'Bat', statMultiplier: 0.7, baseStats: { strength: 3, vitality: 2, dexterity: 6, luck: 4, intelligence: 1, focus: 2 } },
  SPIDER: { id: 'SPIDER', name: 'Spider', statMultiplier: 0.9, baseStats: { strength: 5, vitality: 4, dexterity: 5, luck: 3, intelligence: 2, focus: 3 } },
  CRYSTAL_STAG: { id: 'CRYSTAL_STAG', name: 'Crystal Stag', statMultiplier: 1.15, baseStats: { strength: 7, vitality: 7, dexterity: 6, luck: 4, intelligence: 5, focus: 6 } },
  VOID_MANTIS: { id: 'VOID_MANTIS', name: 'Void Mantis', statMultiplier: 1.25, baseStats: { strength: 8, vitality: 4, dexterity: 9, luck: 5, intelligence: 5, focus: 7 } },
}

// ─────────────────────────────────────────────────────────────
// Pure utility functions (inlined — no src/ imports)
// ─────────────────────────────────────────────────────────────

function getRandomMonsterId(): string {
  return MONSTER_IDS[Math.floor(Math.random() * MONSTER_IDS.length)]
}

function monsterStatForLevel(base: number, level: number, multiplier: number): number {
  return Math.round(base + (level - 1) * 0.5 * multiplier)
}

function generateMonster(monsterId: string, level: number, powerMultiplier = 1): Character {
  const def = MONSTER_DEFS[monsterId] || MONSTER_DEFS.GOBLIN
  const m = def.statMultiplier * powerMultiplier
  const b = def.baseStats
  const hp = Math.round((20 + level * 5 + Math.round(b.vitality * def.statMultiplier * 2)) * powerMultiplier)
  return {
    level,
    hp,
    maxHp: hp,
    strength: monsterStatForLevel(b.strength, level, m),
    vitality: monsterStatForLevel(b.vitality, level, m),
    dexterity: monsterStatForLevel(b.dexterity, level, m),
    luck: monsterStatForLevel(b.luck, level, m),
    intelligence: monsterStatForLevel(b.intelligence, level, m),
    focus: monsterStatForLevel(b.focus, level, m),
    experience: 0,
    statPoints: 0,
  }
}

function getReferenceMonster(level: number): Character {
  return generateMonster('GOBLIN', level)
}

function calculateCombatStats(c: Character) {
  const attack = c.strength * 0.6 + c.dexterity * 0.2 + c.intelligence * 0.2
  const defense = c.vitality * 0.5 + c.luck * 0.2
  const speed = c.dexterity * 0.5 + c.focus * 0.3
  return { attack, defense, speed }
}

interface CombatResult {
  winner: 'attacker' | 'defender'
  hpLoss: number
}

function simulateCombat(attacker: Character, defender: Character): CombatResult {
  const aStats = calculateCombatStats(attacker)
  const dStats = calculateCombatStats(defender)

  const attackRoll = aStats.attack * (0.8 + Math.random() * 0.4)
  const defenseRoll = dStats.defense * (0.8 + Math.random() * 0.4)

  const attackerValue = attackRoll + aStats.speed * 0.1
  const defenderValue = defenseRoll + dStats.speed * 0.1

  return attackerValue >= defenderValue
    ? { winner: 'attacker', hpLoss: Math.max(1, Math.floor(attackRoll - defenseRoll * 0.5)) }
    : { winner: 'defender', hpLoss: Math.max(1, Math.floor(dStats.attack * (0.8 + Math.random() * 0.4) - aStats.defense * 0.3)) }
}

export function xpForNextLevel(level: number): number {
  if (level >= 99) return Infinity
  const shifted = Math.max(1, level - EARLY_SHIFT)
  return Math.floor(120 * Math.pow(shifted, 1.65))
}

export function totalXpForLevel(level: number): number {
  if (level <= 1) return 0
  let total = 0
  for (let i = 1; i < level; i++) total += xpForNextLevel(i)
  return Math.floor(total)
}

function gainXp(character: Character, xp: number): { updatedCharacter: Character; levelsGained: number } {
  let { level, experience } = character
  const startingLevel = level
  experience += xp

  while (level < 99) {
    if (experience >= totalXpForLevel(level + 1)) {
      level++
    } else {
      break
    }
  }

  const levelsGained = level - startingLevel
  const updatedCharacter: Character = {
    ...character,
    level,
    experience,
    maxHp: (character.maxHp || 100) + levelsGained * HP_PER_LEVEL,
    hp: (character.hp || 100) + levelsGained * HP_PER_LEVEL,
  }

  return { updatedCharacter, levelsGained }
}

function autoAllocateStatPointsRandom(character: Character, points: number): Character {
  const stats = ['strength', 'vitality', 'dexterity', 'luck', 'intelligence', 'focus'] as const
  const updated = { ...character }
  for (let i = 0; i < points; i++) {
    const key = stats[Math.floor(Math.random() * stats.length)]
    updated[key] = (updated[key] || 0) + 1
    updated.statPoints = (updated.statPoints || 0) - 1
  }
  return updated
}

function applyEquipmentToCharacter(character: Character): Character {
  return { ...character }
}

function computeEfficiency(playerStats: ReturnType<typeof calculateCombatStats>, monsterStats: ReturnType<typeof calculateCombatStats>, dexterity: number) {
  const powerRatio = Math.min(playerStats.attack / Math.max(monsterStats.defense, 1), MAX_POWER_RATIO)
  const speedRatio = playerStats.speed / Math.max(monsterStats.speed, 1)
  const efficiency = Math.min(powerRatio * 0.6 + speedRatio * 0.4, 1.0)
  const effectiveInterval = Math.max(MIN_INTERVAL, BASE_INTERVAL - Math.round(dexterity * SPEED_FACTOR * 1000) - Math.round(powerRatio * POWER_RATIO_FACTOR * 1000))
  const xpBonusMultiplier = 1 + (powerRatio - 1) * XP_BONUS_RATIO
  return { powerRatio, efficiency, effectiveInterval, xpBonusMultiplier }
}

export function calculateOfflineFightsWithEfficiency(start: number, end: number, interval: number): number {
  const elapsed = end - start
  if (elapsed <= 0 || interval <= 0) return 0
  const cappedElapsed = Math.min(elapsed, MAX_OFFLINE_HOURS * 60 * 60 * 1000)
  const timeFights = Math.floor(cappedElapsed / interval)
  const budgetFights = Math.floor((cappedElapsed / DAY_MS) * OFFLINE_FIGHTS_PER_DAY)
  return Math.min(timeFights, budgetFights, MAX_IDLE_FIGHTS)
}

export function calculateIdleXp(
  won: boolean,
  level: number,
  boostMult?: number,
  boostUntil?: string | null,
): number {
  const baseXp = won ? 90 : 30
  const levelScaling = 1 + (level - 1) * 0.06
  const variance = 0.9 + Math.random() * 0.2
  let xp = Math.floor(baseXp * levelScaling * IDLE_MODIFIER * variance)
  if (boostMult && boostMult > 1 && boostUntil) {
    const untilMs = new Date(boostUntil).getTime()
    if (!Number.isNaN(untilMs) && Date.now() < untilMs) {
      xp = Math.floor(xp * boostMult)
    }
  }
  return xp
}

export function calculateOfflineIdleXp(
  won: boolean,
  level: number,
  boostMult?: number,
  boostUntil?: string | null,
): number {
  return Math.floor(calculateIdleXp(won, level, boostMult, boostUntil) * OFFLINE_XP_MODIFIER)
}

export function calculateDualOfflineIdleXp(
  won: boolean,
  level: number,
  context: DualActiveContext,
  boostMult?: number,
  boostUntil?: string | null,
): number {
  const fights = Math.min(
    Math.max(0, context.recentActiveFights + context.activeWinStreak),
    DUAL_SYNERGY_FIGHTS_CAP,
  )
  const synergy = Math.min(fights * DUAL_SYNERGY_PER_ACTIVE_FIGHT, DUAL_SYNERGY_BONUS)
  const raw = calculateOfflineIdleXp(won, level, boostMult, boostUntil)
    * DUAL_PASSIVE_XP_MULTIPLIER * (1 + synergy)
  const active = Math.max(0, context.activeXpReference)
  if (!Number.isFinite(active) || active <= 0) return Math.floor(raw)
  return Math.floor(Math.min(raw, active * DUAL_MAX_PASSIVE_RATIO))
}

export function getServerDailyResetKey(
  timestamp: number,
  timeZone: string = DAILY_RESET_TIMEZONE,
): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const values: Record<string, string> = {}
  for (const part of formatter.formatToParts(new Date(timestamp))) {
    if (part.type !== 'literal') values[part.type] = part.value
  }
  return `${values.year}-${values.month}-${values.day}`
}

export const BIOME_RUSH_BONUS = 0.5

export function getServerZonedWeekday(timestamp: number): number {
  return new Date(`${getServerDailyResetKey(timestamp)}T00:00:00Z`).getUTCDay()
}

export function isBiomeRushActive(timestamp: number = Date.now()): boolean {
  const weekday = getServerZonedWeekday(timestamp)
  return weekday === 0 || weekday === 6
}

// Miroir serveur approché du Rush (#1874) : le payload characters ne porte pas
// le biome actif du joueur, donc multiplicateur plat le week-end (parité
// exacte impossible sans schéma). Le client applique la règle précise
// (base du biome actif + 0,5 si rushé effectif, cf. useIdleCombat).
export function getBiomeRushMultiplier(timestamp: number = Date.now()): number {
  return isBiomeRushActive(timestamp) ? 1 + BIOME_RUSH_BONUS : 1
}

export function getDualActiveContext(
  fightHistory: Array<{ date: number; won: boolean; xpGained?: number }> | null | undefined,
  now: number = Date.now(),
): DualActiveContext {
  const dayKey = getServerDailyResetKey(now)
  const today = (fightHistory ?? [])
    .filter((fight) => Number.isFinite(fight.date) && getServerDailyResetKey(fight.date) === dayKey)
    .sort((left, right) => right.date - left.date)

  let activeWinStreak = 0
  for (const fight of today) {
    if (!fight.won) break
    activeWinStreak++
  }

  return {
    recentActiveFights: today.length,
    activeWinStreak,
    activeXpReference: today.reduce((total, fight) => {
      const xp = fight.xpGained
      return total + (typeof xp === 'number' && Number.isFinite(xp) ? Math.max(0, xp) : 0)
    }, 0),
  }
}

export function calculateDailyLoginEssence(
  lastClaimDay: string | null | undefined,
  now: number = Date.now(),
  amount: number = DAILY_LOGIN_ESSENCE,
): number {
  if (amount <= 0) return 0
  if (lastClaimDay === getServerDailyResetKey(now)) return 0
  return amount
}

export function applyDailyLoginClaim(
  character: Character,
  dailyTrackingAvailable: boolean,
  now: number = Date.now(),
  amount: number = DAILY_LOGIN_ESSENCE,
): { character: Character; claimed: number } {
  if (!dailyTrackingAvailable) return { character, claimed: 0 }
  const claimed = calculateDailyLoginEssence(character.lastDailyEssenceClaim, now, amount)
  if (claimed <= 0) return { character, claimed: 0 }
  return {
    character: {
      ...character,
      essence: (character.essence ?? 0) + claimed,
      lastDailyEssenceClaim: getServerDailyResetKey(now),
    },
    claimed,
  }
}

export function isMissingDailyEssenceColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false
  if (error.code !== 'PGRST204' && error.code !== '42703') return false
  return /last_daily_essence_claim/.test(error.message ?? '')
}

// ─────────────────────────────────────────────────────────────
// Idle processor logic
// ─────────────────────────────────────────────────────────────

const IDLE_WINDOW_MS = IDLE_SWEEP_WINDOW_MS

const SELECT_COLUMNS = [
  'id', 'name', 'level', 'hp', 'max_hp',
  'strength', 'vitality', 'dexterity', 'luck', 'intelligence', 'focus',
  'experience', 'stat_points', 'last_idle_check',
  'auto_mode', 'is_bot', 'equipped_items',
  'idle_streak', 'idle_max_streak', 'idle_total_kills', 'idle_total_xp',
  'essence', 'last_active',
  'idle_boost_until', 'idle_boost_mult', 'fight_history',
].join(',')

const SELECT_COLUMNS_WITH_DAILY = `${SELECT_COLUMNS},last_daily_essence_claim`
const SELECT_COLUMNS_WITH_COMPANION = `${SELECT_COLUMNS},companion`
const SELECT_COLUMNS_WITH_DAILY_AND_COMPANION = `${SELECT_COLUMNS_WITH_DAILY},companion`

const COMPANION_COLUMN_PATTERN = /companion/

export const COMPANION_MAX_LEVEL = 50

export function companionXpForLevel(level: number): number {
  if (level >= COMPANION_MAX_LEVEL) return Infinity
  const safeLevel = Math.max(1, Math.floor(level))
  return Math.floor(100 * Math.pow(safeLevel, 1.35))
}

export function totalCompanionXpForLevel(level: number): number {
  const target = Math.max(1, Math.min(COMPANION_MAX_LEVEL, Math.floor(level)))
  let total = 0
  for (let i = 1; i < target; i++) total += companionXpForLevel(i)
  return total
}

export function getCompanionLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp))
  let level = 1
  while (level < COMPANION_MAX_LEVEL && safeXp >= totalCompanionXpForLevel(level + 1)) {
    level++
  }
  return level
}

export function applyCompanionIdleXp(
  companion: CompanionState | null | undefined,
  idleXp: number,
): CompanionState | undefined {
  if (!companion?.id) return companion ?? undefined
  const gained = Math.max(0, Math.floor(idleXp))
  if (gained <= 0) {
    const xp = Math.max(0, Math.floor(companion.xp ?? 0))
    return { ...companion, xp, level: getCompanionLevelFromXp(xp) }
  }
  const xp = Math.max(0, Math.floor(companion.xp ?? 0)) + gained
  const level = getCompanionLevelFromXp(xp)
  return { ...companion, xp, level }
}

export function isMissingCompanionColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false
  if (error.code !== 'PGRST204' && error.code !== '42703') return false
  return COMPANION_COLUMN_PATTERN.test(error.message ?? '')
}

const REMOTE_ESSENCE_RATE_KEY = 'IDLE.ESSENCE_RATE'

function isValidRemoteRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

export async function loadEssenceRate(supabase: SupabaseClient): Promise<number> {
  try {
    const { data, error } = await supabase
      .from('game_config')
      .select('key,value')
      .eq('key', REMOTE_ESSENCE_RATE_KEY)
      .maybeSingle()
    if (error || !data || !isValidRemoteRate(data.value)) return ESSENCE_BASE_RATE
    return data.value
  } catch {
    return ESSENCE_BASE_RATE
  }
}

export function calculateIdleEssence(
  won: boolean,
  level: number,
  intelligence?: number,
  focus?: number,
  baseRate: number = ESSENCE_BASE_RATE,
): number {
  const appliedRate = won ? baseRate : baseRate * ESSENCE_LOSS_RATIO
  const levelScaling = 1 + (level - 1) * ESSENCE_LEVEL_SCALE
  const statMultiplier = Math.max(0.5, 1 + ((intelligence ?? 10) + (focus ?? 10) - 20) * 0.01)
  const earlyGameMult = level <= ESSENCE_EARLY_GAME_MAX_LEVEL ? ESSENCE_EARLY_GAME_MULT : 1
  return appliedRate * levelScaling * statMultiplier * OFFLINE_ESSENCE_MODIFIER * earlyGameMult
}

function simulateIdleGains(
  char: Character,
  idleMs: number,
  essenceBaseRate: number = ESSENCE_BASE_RATE,
  now: number = Date.now(),
): { updated: Character; fights: number } | null {
  if (idleMs <= 30_000) return null

  const effectiveChar = applyEquipmentToCharacter(char)
  const playerStats = calculateCombatStats(char)
  const refMonster = getReferenceMonster(char.level)
  const monsterStats = calculateCombatStats(refMonster)
  const eff = computeEfficiency(playerStats, monsterStats, effectiveChar.dexterity)
  const effectiveInterval = eff.effectiveInterval

  const totalFights = calculateOfflineFightsWithEfficiency(0, idleMs, effectiveInterval)
  if (totalFights <= 0) return null

  let current = { ...char }
  let streak = current.idleStreak ?? 0
  let kills = current.idleTotalKills ?? 0
  let idleTotal = current.idleTotalXp ?? 0
  let essenceAccum = 0
  const rushMultiplier = getBiomeRushMultiplier(now)
  const dualContext = getDualActiveContext(char.fightHistory)

  for (let f = 0; f < totalFights; f++) {
    const monsterId = getRandomMonsterId()
    const monster = generateMonster(monsterId, current.level, IDLE_MONSTER_POWER_MULT)
    const combat = simulateCombat(current, monster)
    const won = combat.winner === 'attacker'

    const baseXp = calculateDualOfflineIdleXp(
      won,
      current.level,
      dualContext,
      current.idleBoostMult,
      current.idleBoostUntil,
    )
    const xpBonus = eff.xpBonusMultiplier - 1
    const streakBonus = Math.min(streak * STREAK_BONUS_PER_STEP, STREAK_BONUS_CAP)
    const finalXp = Math.floor(baseXp * (1 + xpBonus) * (1 + streakBonus) * rushMultiplier)
    const updatedCompanion = applyCompanionIdleXp(current.companion, finalXp)

    const essenceGain = calculateIdleEssence(won, current.level, current.intelligence, current.focus, essenceBaseRate) * eff.xpBonusMultiplier * rushMultiplier
    essenceAccum += essenceGain

    const result = gainXp(current, finalXp)
    const pointsGained = result.levelsGained * POINTS_PER_LEVEL
    if (won) { streak++; kills++ } else { streak = 0 }
    idleTotal += finalXp

    const updated = {
      ...result.updatedCharacter,
      idleStreak: streak,
      idleMaxStreak: Math.max(streak, current.idleMaxStreak ?? 0),
      idleTotalKills: kills,
      idleTotalXp: idleTotal,
      statPoints: (result.updatedCharacter.statPoints ?? 0) + pointsGained,
      ...(updatedCompanion !== undefined ? { companion: updatedCompanion } : {}),
    }

    current = updated.autoMode && pointsGained > 0
      ? autoAllocateStatPointsRandom(updated, pointsGained)
      : updated
  }

  const essenceDelta = essenceAccum
  if (essenceDelta > 0) {
    current = { ...current, essence: (current.essence ?? 0) + essenceDelta }
  }

  return { updated: current, fights: totalFights }
}

function toSupabaseUpdates(c: Character, now: string): Record<string, any> {
  return {
    last_idle_check: now,
    experience: c.experience,
    level: c.level,
    hp: c.hp,
    max_hp: c.maxHp,
    strength: c.strength,
    vitality: c.vitality,
    dexterity: c.dexterity,
    luck: c.luck,
    intelligence: c.intelligence,
    focus: c.focus,
    stat_points: c.statPoints,
    idle_streak: c.idleStreak,
    idle_max_streak: c.idleMaxStreak,
    idle_total_kills: c.idleTotalKills,
    idle_total_xp: c.idleTotalXp,
    essence: c.essence,
    ...(c.idleBoostUntil !== undefined ? { idle_boost_until: c.idleBoostUntil } : {}),
    ...(c.idleBoostMult !== undefined ? { idle_boost_mult: c.idleBoostMult } : {}),
    ...(c.lastDailyEssenceClaim !== undefined
      ? { last_daily_essence_claim: c.lastDailyEssenceClaim }
      : {}),
    ...(c.companion !== undefined ? { companion: c.companion } : {}),
  }
}

function toClientResponse(c: Character, now: string): Record<string, any> {
  return {
    lastIdleCheck: now,
    experience: c.experience,
    level: c.level,
    hp: c.hp,
    maxHp: c.maxHp,
    strength: c.strength,
    vitality: c.vitality,
    dexterity: c.dexterity,
    luck: c.luck,
    intelligence: c.intelligence,
    focus: c.focus,
    statPoints: c.statPoints,
    idleStreak: c.idleStreak,
    idleMaxStreak: c.idleMaxStreak,
    idleTotalKills: c.idleTotalKills,
    idleTotalXp: c.idleTotalXp,
    essence: c.essence,
    lastDailyEssenceClaim: c.lastDailyEssenceClaim,
    idleBoostUntil: c.idleBoostUntil ?? null,
    idleBoostMult: c.idleBoostMult ?? 1,
    ...(c.companion !== undefined ? { companion: c.companion } : {}),
  }
}

interface ProcessResult {
  updated: Character | null
  conflict?: boolean
  fights: number
  xp: number
  levels: number
  essence: number
  dailyEssence: number
  writeError?: string
}

async function processCharacter(
  candidate: { id: string; char: Character; lastCheck: number; dailyTrackingAvailable: boolean; companionTrackingAvailable: boolean },
  supabase: any,
  essenceBaseRate: number = ESSENCE_BASE_RATE,
): Promise<ProcessResult> {
  const nowMs = Date.now()
  const now = new Date(nowMs).toISOString()
  const idleMs = nowMs - candidate.lastCheck

  const writeDailyOnly = async (): Promise<ProcessResult> => {
    const { character: claimedChar, claimed } = applyDailyLoginClaim(
      candidate.char,
      candidate.dailyTrackingAvailable,
      nowMs,
    )
    if (claimed <= 0) {
      return { updated: null, fights: 0, xp: 0, levels: 0, essence: 0, dailyEssence: 0 }
    }
    const updates = {
      essence: claimedChar.essence,
      last_daily_essence_claim: claimedChar.lastDailyEssenceClaim,
    }
    const { error } = await supabase.from('characters').update(updates).eq('id', candidate.id)
    if (error) {
      console.error('[IdleProcessor] Daily claim write failed for', candidate.id, error.message)
      return {
        updated: null, fights: 0, xp: 0, levels: 0, essence: 0, dailyEssence: 0,
        writeError: error.message,
      }
    }
    return {
      updated: claimedChar, fights: 0, xp: 0, levels: 0,
      essence: claimed, dailyEssence: claimed,
    }
  }

  if (idleMs <= 30_000) {
    return writeDailyOnly()
  }

  // ── Anti-conflit: vérifie que last_idle_check n'a pas changé ──
  // Empêche le cron d'écraser les données traitées par on-demand
  const { data: freshRow } = await supabase
    .from('characters')
    .select('last_idle_check')
    .eq('id', candidate.id)
    .single()

  if (freshRow) {
    const freshCheck = new Date(freshRow.last_idle_check).getTime()
    // Si last_idle_check a été mis à jour entre la lecture et maintenant
    // (par un appel on-demand), on skip pour éviter la race condition
    if (candidate.lastCheck > 0 && freshCheck !== candidate.lastCheck) {
      return { updated: null, conflict: true, fights: 0, xp: 0, levels: 0, essence: 0, dailyEssence: 0 }
    }
  }

  const result = simulateIdleGains(candidate.char, idleMs, essenceBaseRate, nowMs)
  if (!result) {
    return writeDailyOnly()
  }

  const { character: claimedChar, claimed } = applyDailyLoginClaim(
    result.updated,
    candidate.dailyTrackingAvailable,
    nowMs,
  )
  const levelDiff = claimedChar.level - candidate.char.level
  const xpDiff = (claimedChar.experience ?? 0) - (candidate.char.experience ?? 0)
  const essenceDiff = (claimedChar.essence ?? 0) - (candidate.char.essence ?? 0)
  const updates = toSupabaseUpdates(claimedChar, now)
  const payload = updates
  let updErr = (await supabase.from('characters').update(payload).eq('id', candidate.id)).error
  if (updErr && isMissingCompanionColumn(updErr)) {
    delete payload.companion
    updErr = (await supabase.from('characters').update(payload).eq('id', candidate.id)).error
  }
  if (updErr) {
    console.error('[IdleProcessor] Write failed for', candidate.id, updErr.message)
    return {
      updated: null, conflict: false, fights: 0, xp: 0, levels: 0, essence: 0, dailyEssence: 0,
      writeError: updErr.message,
    }
  }

  return {
    updated: claimedChar,
    fights: result.fights,
    xp: xpDiff,
    levels: levelDiff,
    essence: essenceDiff,
    dailyEssence: claimed,
  }
}

function buildCandidate(
  row: Record<string, any>,
  dailyTrackingAvailable: boolean,
  companionTrackingAvailable: boolean,
): { id: string; char: Character; lastCheck: number; dailyTrackingAvailable: boolean; companionTrackingAvailable: boolean } {
  const lastCheck = row.last_idle_check ? new Date(row.last_idle_check).getTime() : 0
  return {
    id: row.id as string,
    char: {
      id: row.id,
      name: row.name,
      level: row.level ?? 1,
      hp: row.hp ?? 100,
      maxHp: row.max_hp ?? 100,
      strength: row.strength ?? 10,
      vitality: row.vitality ?? 10,
      dexterity: row.dexterity ?? 10,
      luck: row.luck ?? 10,
      intelligence: row.intelligence ?? 10,
      focus: row.focus ?? BASE_VALUE,
      experience: row.experience ?? 0,
      statPoints: row.stat_points ?? 0,
      isBot: row.is_bot ?? false,
      autoMode: row.auto_mode ?? false,
      equippedItems: row.equipped_items ?? { weapon: null, armor: null, accessory: null },
      idleStreak: row.idle_streak ?? 0,
      idleMaxStreak: row.idle_max_streak ?? 0,
      idleTotalKills: row.idle_total_kills ?? 0,
      idleTotalXp: row.idle_total_xp ?? 0,
      essence: row.essence ?? 0,
      lastIdleCheck: lastCheck,
      lastDailyEssenceClaim: dailyTrackingAvailable ? (row.last_daily_essence_claim ?? null) : undefined,
      idleBoostUntil: row.idle_boost_until ?? null,
      idleBoostMult: typeof row.idle_boost_mult === 'number' ? row.idle_boost_mult : 1,
      fightHistory: Array.isArray(row.fight_history)
        ? row.fight_history as Character['fightHistory']
        : undefined,
      ...(companionTrackingAvailable && row.companion != null ? { companion: row.companion as CompanionState } : {}),
    } as Character,
    lastCheck,
    dailyTrackingAvailable,
    companionTrackingAvailable,
  }
}

// ─────────────────────────────────────────────────────────────
// Batched idle writes (one round-trip per sweep)
// ─────────────────────────────────────────────────────────────

/** One row of the apply_idle_updates payload. */
export interface IdleBatchUpdate extends Record<string, unknown> {
  id: string
  /** Value read by the sweep: the RPC refuses the row if the column moved. */
  expected_last_check: string | null
}

/**
 * Detects a project where the apply_idle_updates RPC is not installed yet.
 * PostgREST answers PGRST202 (schema cache) or Postgres 42883 (undefined
 * function) while the migration issue is pending.
 */
export function isMissingIdleBatchFunction(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false
  if (error.code === 'PGRST202' || error.code === '42883') return true
  const message = error.message ?? ''
  return /apply_idle_updates/.test(message) && /(schema cache|does not exist)/i.test(message)
}

/**
 * Computes one cron write without any network round-trip. Returns null when the
 * character has nothing to persist (no fight, no daily claim), which is rare
 * for the 12-minute sweep but keeps an idle sweep from writing no-op rows.
 */
export function buildIdleBatchUpdate(
  candidate: { id: string; char: Character; lastCheck: number; dailyTrackingAvailable: boolean },
  essenceBaseRate: number,
  nowMs: number,
): IdleBatchUpdate | null {
  const idleMs = nowMs - candidate.lastCheck
  const result = idleMs > 30_000 ? simulateIdleGains(candidate.char, idleMs, essenceBaseRate, nowMs) : null
  const { character: claimedChar, claimed } = applyDailyLoginClaim(
    result?.updated ?? candidate.char,
    candidate.dailyTrackingAvailable,
    nowMs,
  )
  const expectedLastCheck = candidate.lastCheck > 0
    ? new Date(candidate.lastCheck).toISOString()
    : null

  if (!result) {
    // No fight budget elapsed: only the daily login claim can still be due.
    if (claimed <= 0) return null
    return {
      id: candidate.id,
      expected_last_check: expectedLastCheck,
      essence: claimedChar.essence,
      last_daily_essence_claim: claimedChar.lastDailyEssenceClaim,
    }
  }

  return {
    ...toSupabaseUpdates(claimedChar, new Date(nowMs).toISOString()),
    id: candidate.id,
    expected_last_check: expectedLastCheck,
  }
}

function readBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())) }
      catch { resolve({}) }
    })
  })
}

// ─────────────────────────────────────────────────────────────
// Handler
// ─────────────────────────────────────────────────────────────

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'POST required' }))
    return
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseKey) {
    const missing = [
      !supabaseUrl ? 'SUPABASE_URL' : null,
      !supabaseKey ? 'SUPABASE_SERVICE_ROLE_KEY' : null,
    ].filter(Boolean)
    console.error('[IdleProcessor] Missing env vars:', missing.join(', '))
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({
      error: `Missing ${missing.join(' and ')}`,
      missing_env: missing,
      hint: 'Define them in Cloudflare Pages (Settings > Environment variables, Production) or GitHub Actions secrets, then redeploy.',
    }))
    return
  }

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const essenceBaseRate = await loadEssenceRate(supabase)

  const body = await readBody(req)

  // ── On-demand: single character ──
  if (body?.character_id) {
    const queryCharacter = (columns: string) => supabase
      .from('characters')
      .select(columns)
      .eq('id', body.character_id)
      .single()

    let dailyTrackingAvailable = true
    let companionTrackingAvailable = true
    let { data, error } = await queryCharacter(SELECT_COLUMNS_WITH_DAILY_AND_COMPANION)
    if (error && isMissingCompanionColumn(error)) {
      companionTrackingAvailable = false
      ;({ data, error } = await queryCharacter(SELECT_COLUMNS_WITH_DAILY))
    }
    if (error && isMissingDailyEssenceColumn(error)) {
      dailyTrackingAvailable = false
      ;({ data, error } = await queryCharacter(companionTrackingAvailable ? SELECT_COLUMNS_WITH_COMPANION : SELECT_COLUMNS))
    }
    if (error && isMissingCompanionColumn(error)) {
      companionTrackingAvailable = false
      ;({ data, error } = await queryCharacter(dailyTrackingAvailable ? SELECT_COLUMNS_WITH_DAILY : SELECT_COLUMNS))
    }

    if (error || !data) {
      let dbTarget = 'invalid-url'
      try { dbTarget = new URL(supabaseUrl).host } catch { /* keep default */ }
      res.writeHead(error ? 500 : 404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        error: error ? 'DB query failed' : 'Character not found',
        db_target: dbTarget,
        detail: error?.message ?? null,
      }))
      return
    }

    const candidate = buildCandidate(data as Record<string, any>, dailyTrackingAvailable, companionTrackingAvailable)

    const result = await processCharacter(candidate, supabase, essenceBaseRate)

    const nowStr = new Date().toISOString()
    const responseIdleCheck = result.fights > 0 || candidate.lastCheck <= 0
      ? nowStr
      : new Date(candidate.lastCheck).toISOString()
    const updatedPayload = result.updated
      ? toClientResponse(result.updated, responseIdleCheck)
      : result.conflict
        ? null
        : toClientResponse(candidate.char, responseIdleCheck)

    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({
      character_id: body.character_id,
      updated: updatedPayload,
      fights: result.fights,
      xp: result.xp,
      levels: result.levels,
      essence: result.essence,
      daily_essence: result.dailyEssence,
      ...(result.writeError ? { write_error: result.writeError } : {}),
    }))
    return
  }

  // ── Cron mode ──
  // Cloudflare Pages Functions have a tight wall-clock budget; processing every
  // eligible character at once made the endpoint hang (0-byte timeout) so cron
  // never granted offline XP. cron-job.org runs every 12 minutes — the value of
  // IDLE_SWEEP_WINDOW_MS — so a faster cron would only multiply Supabase
  // API-gateway log lines (Logs Ingest quota) with no extra reward.
  //
  // One RPC (apply_idle_updates) replaces the per-character read+write pair:
  // the simulation stays in TypeScript (no game formula duplicated in SQL), the
  // function only applies the precomputed rows, and its WHERE clause keeps the
  // anti-conflict guarantee (last_idle_check must still match what the sweep
  // read). Falls back to the legacy per-character loop until the migration
  // issue is executed (deploy-before-migrate).
  const cronLimit = 25
  const cronBatchSize = 5
  const cutoff = new Date(Date.now() - IDLE_WINDOW_MS).toISOString()
  // Oldest sweep first: without ORDER BY, Postgres returns the first physical
  // rows, which requalify 12 min after being processed and monopolise every
  // sweep — deeper rows then never receive offline gains (starvation).
  const queryIdle = (columns: string) => supabase
    .from('characters')
    .select(columns)
    .or(`last_idle_check.is.null,last_idle_check.lt.${cutoff}`)
    .is('pending_fight', null)
    .order('last_idle_check', { ascending: true, nullsFirst: true })
    .limit(cronLimit)

  let dailyTrackingAvailable = true
  let companionTrackingAvailable = true
  let { data, error } = await queryIdle(SELECT_COLUMNS_WITH_DAILY_AND_COMPANION)
  if (error && isMissingCompanionColumn(error)) {
    companionTrackingAvailable = false
    ;({ data, error } = await queryIdle(SELECT_COLUMNS_WITH_DAILY))
  }
  if (error && isMissingDailyEssenceColumn(error)) {
    dailyTrackingAvailable = false
    ;({ data, error } = await queryIdle(companionTrackingAvailable ? SELECT_COLUMNS_WITH_COMPANION : SELECT_COLUMNS))
  }
  if (error && isMissingCompanionColumn(error)) {
    companionTrackingAvailable = false
    ;({ data, error } = await queryIdle(dailyTrackingAvailable ? SELECT_COLUMNS_WITH_DAILY : SELECT_COLUMNS))
  }

  if (error) {
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: error.message }))
    return
  }

  if (!data || data.length === 0) {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ processed: 0, message: 'No idle characters' }))
    return
  }

  const candidates = (data as Record<string, any>[]).map((row) =>
    buildCandidate(row, dailyTrackingAvailable, companionTrackingAvailable),
  )

  const nowMs = Date.now()
  const rows = candidates
    .map((candidate) => buildIdleBatchUpdate(candidate, essenceBaseRate, nowMs))
    .filter((row): row is IdleBatchUpdate => row !== null)

  if (rows.length > 0) {
    const { data: appliedCount, error: writeError } = await supabase
      .rpc('apply_idle_updates', { p_updates: rows })

    if (!writeError) {
      const applied = typeof appliedCount === 'number' ? appliedCount : rows.length
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({
        processed: candidates.length,
        applied,
        batch_limit: cronLimit,
        mode: 'batch',
      }))
      return
    }

    if (!isMissingIdleBatchFunction(writeError)) {
      console.error('[IdleProcessor] Batch write failed:', writeError.message)
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: writeError.message }))
      return
    }
    console.warn('[IdleProcessor] apply_idle_updates missing — falling back to per-character writes')
  } else {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({
      processed: candidates.length,
      applied: 0,
      batch_limit: cronLimit,
      mode: 'batch',
    }))
    return
  }

  // Legacy path while the migration issue is pending: one round-trip per character.
  let processed = 0
  for (let i = 0; i < candidates.length; i += cronBatchSize) {
    const batch = candidates.slice(i, i + cronBatchSize)
    await Promise.all(batch.map((c) => processCharacter(c, supabase, essenceBaseRate)))
    processed += batch.length
  }
  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ processed, applied: processed, batch_limit: cronLimit, mode: 'legacy' }))
}
