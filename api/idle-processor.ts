import { createClient } from '@supabase/supabase-js'
import { IncomingMessage, ServerResponse } from 'http'

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

interface CompanionJournalEntry {
  day: string
  kind: 'return' | 'bored' | 'evolved'
  text: string
}

interface CharacterCompanion {
  id?: string
  xp?: number
  level?: number
  journal?: CompanionJournalEntry[]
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
  companion?: CharacterCompanion | null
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
const ESSENCE_BASE_RATE = 0.18
const ESSENCE_LOSS_RATIO = 0.3
const ESSENCE_LEVEL_SCALE = 0.03
export const ESSENCE_EARLY_GAME_MAX_LEVEL = 5
export const ESSENCE_EARLY_GAME_MULT = 2
export const DAILY_LOGIN_ESSENCE = 5
const DAILY_RESET_TIMEZONE = 'Europe/Paris'
// Offline (cron-processed) essence earns a fraction of the watching rate —
// watching the Idle Runner stays the best income, AFK nights stay modest.
export const OFFLINE_ESSENCE_MODIFIER = 0.15

// Aligned with src/config idleConfig.ts (XP_MODIFIER) and src/utils/xpUtils.ts (EARLY_SHIFT)
// NOTE: these MUST stay in sync with the client — when the client curve changes,
// update xpCurveSync.test.ts to catch drift.
export const EARLY_SHIFT = 0
export const IDLE_MODIFIER = 0.5
export const OFFLINE_XP_MODIFIER = 0.5
export const MAX_OFFLINE_HOURS = 24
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

function generateMonster(monsterId: string, level: number): Character {
  const def = MONSTER_DEFS[monsterId] || MONSTER_DEFS.GOBLIN
  const m = def.statMultiplier
  const b = def.baseStats
  return {
    level,
    hp: 20 + level * 5 + Math.round(b.vitality * m * 2),
    maxHp: 20 + level * 5 + Math.round(b.vitality * m * 2),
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

export function calculateIdleXp(won: boolean, level: number): number {
  const baseXp = won ? 90 : 30
  const levelScaling = 1 + (level - 1) * 0.06
  const variance = 0.9 + Math.random() * 0.2
  return Math.floor(baseXp * levelScaling * IDLE_MODIFIER * variance)
}

export function calculateOfflineIdleXp(won: boolean, level: number): number {
  return Math.floor(calculateIdleXp(won, level) * OFFLINE_XP_MODIFIER)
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

const COMPANION_MAX_LEVEL = 50
const COMPANION_XP_PER_LEVEL = 120

function normalizeCompanion(raw: unknown): CharacterCompanion | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const obj = raw as Record<string, unknown>
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : undefined
  const xp = typeof obj.xp === 'number' && Number.isFinite(obj.xp) ? Math.max(0, Math.floor(obj.xp)) : undefined
  const level = typeof obj.level === 'number' && Number.isFinite(obj.level)
    ? Math.max(1, Math.min(COMPANION_MAX_LEVEL, Math.floor(obj.level)))
    : undefined
  const pity = typeof obj.pity === 'number' && Number.isFinite(obj.pity) ? Math.max(0, Math.floor(obj.pity)) : undefined
  const journal = Array.isArray(obj.journal)
    ? obj.journal
        .filter((entry): entry is CompanionJournalEntry => Boolean(entry) && typeof entry === 'object')
        .map((entry) => {
          const e = entry as unknown as Record<string, unknown>
          const day = typeof e.day === 'string' ? e.day : ''
          const kind: CompanionJournalEntry['kind'] =
            e.kind === 'return' || e.kind === 'bored' || e.kind === 'evolved' ? e.kind : 'return'
          const text = typeof e.text === 'string' ? e.text : ''
          return { day, kind, text }
        })
        .filter((entry): entry is CompanionJournalEntry => Boolean(entry.day && entry.text))
    : undefined
  const normalized: CharacterCompanion = {}
  if (id) normalized.id = id
  if (xp !== undefined) normalized.xp = xp
  if (level !== undefined) normalized.level = level
  if (pity !== undefined) normalized.pity = pity
  if (journal && journal.length > 0) normalized.journal = journal
  return Object.keys(normalized).length > 0 ? normalized : undefined
}

function getCompanionLevel(xp: number): number {
  return Math.max(1, Math.min(COMPANION_MAX_LEVEL, Math.floor(Math.max(0, xp) / COMPANION_XP_PER_LEVEL) + 1))
}

function applyCompanionIdleXp(companion: CharacterCompanion | null | undefined, idleXp: number): CharacterCompanion | null | undefined {
  const normalized = normalizeCompanion(companion)
  if (!normalized?.id) return companion ?? undefined
  const gain = Number.isFinite(idleXp) ? Math.max(0, Math.floor(idleXp)) : 0
  const nextXp = (normalized.xp ?? 0) + gain
  return {
    ...normalized,
    xp: nextXp,
    level: getCompanionLevel(nextXp),
  }
}

const SELECT_COLUMNS = [
  'id', 'name', 'level', 'hp', 'max_hp',
  'strength', 'vitality', 'dexterity', 'luck', 'intelligence', 'focus',
  'experience', 'stat_points', 'last_idle_check',
  'auto_mode', 'is_bot', 'equipped_items',
  'idle_streak', 'idle_max_streak', 'idle_total_kills', 'idle_total_xp',
  'essence', 'last_active',
].join(',')

const SELECT_COLUMNS_WITH_DAILY = `${SELECT_COLUMNS},last_daily_essence_claim`
const SELECT_COLUMNS_WITH_COMPANION = `${SELECT_COLUMNS_WITH_DAILY},companion`

export function calculateIdleEssence(won: boolean, level: number, intelligence?: number, focus?: number): number {
  const baseRate = won ? ESSENCE_BASE_RATE : ESSENCE_BASE_RATE * ESSENCE_LOSS_RATIO
  const levelScaling = 1 + (level - 1) * ESSENCE_LEVEL_SCALE
  const statMultiplier = Math.max(0.5, 1 + ((intelligence ?? 10) + (focus ?? 10) - 20) * 0.01)
  const earlyGameMult = level <= ESSENCE_EARLY_GAME_MAX_LEVEL ? ESSENCE_EARLY_GAME_MULT : 1
  return baseRate * levelScaling * statMultiplier * OFFLINE_ESSENCE_MODIFIER * earlyGameMult
}

function simulateIdleGains(char: Character, idleMs: number): { updated: Character; fights: number } | null {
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

  for (let f = 0; f < totalFights; f++) {
    const monsterId = getRandomMonsterId()
    const monster = generateMonster(monsterId, current.level)
    const combat = simulateCombat(current, monster)
    const won = combat.winner === 'attacker'

    const baseXp = calculateOfflineIdleXp(won, current.level)
    const xpBonus = eff.xpBonusMultiplier - 1
    const streakBonus = Math.min(streak * STREAK_BONUS_PER_STEP, STREAK_BONUS_CAP)
    const finalXp = Math.floor(baseXp * (1 + xpBonus) * (1 + streakBonus))

    const essenceGain = calculateIdleEssence(won, current.level, current.intelligence, current.focus) * eff.xpBonusMultiplier
    essenceAccum += essenceGain

    const result = gainXp(current, finalXp)
    const pointsGained = result.levelsGained * POINTS_PER_LEVEL
    if (won) { streak++; kills++ } else { streak = 0 }
    idleTotal += finalXp

    const updated = {
      ...result.updatedCharacter,
      companion: applyCompanionIdleXp(current.companion, finalXp),
      idleStreak: streak,
      idleMaxStreak: Math.max(streak, current.idleMaxStreak ?? 0),
      idleTotalKills: kills,
      idleTotalXp: idleTotal,
      statPoints: (result.updatedCharacter.statPoints ?? 0) + pointsGained,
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
  candidate: { id: string; char: Character; lastCheck: number; dailyTrackingAvailable: boolean; companionAvailable: boolean },
  supabase: any,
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
    const updates: Record<string, unknown> = {
      essence: claimedChar.essence,
      last_daily_essence_claim: claimedChar.lastDailyEssenceClaim,
    }
    if (candidate.companionAvailable && claimedChar.companion !== undefined) {
      updates.companion = claimedChar.companion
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

  const result = simulateIdleGains(candidate.char, idleMs)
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
  if (!candidate.companionAvailable) delete updates.companion
  const { error: updErr } = await supabase.from('characters').update(updates).eq('id', candidate.id)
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
  companionAvailable: boolean,
): { id: string; char: Character; lastCheck: number; dailyTrackingAvailable: boolean; companionAvailable: boolean } {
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
      companion: companionAvailable ? normalizeCompanion(row.companion) : undefined,
    } as Character,
    lastCheck,
    dailyTrackingAvailable,
    companionAvailable,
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

  const body = await readBody(req)

  // ── On-demand: single character ──
  if (body?.character_id) {
    const queryCharacter = (columns: string) => supabase
      .from('characters')
      .select(columns)
      .eq('id', body.character_id)
      .single()

    const isMissingCompanionColumnError = (err: { code?: string; message?: string } | null | undefined): boolean =>
      Boolean(err && (err.code === 'PGRST204' || err.code === '42703') && /companion/.test(err.message ?? ''))

    let dailyTrackingAvailable = true
    let companionAvailable = true
    let queryResult = await queryCharacter(SELECT_COLUMNS_WITH_COMPANION)
    let data = queryResult.data
    let error = queryResult.error
    if (isMissingCompanionColumnError(error)) {
      companionAvailable = false
      queryResult = await queryCharacter(SELECT_COLUMNS_WITH_DAILY)
      data = queryResult.data
      error = queryResult.error
    }
    if (error && isMissingDailyEssenceColumn(error)) {
      dailyTrackingAvailable = false
      const fallbackColumns = companionAvailable ? SELECT_COLUMNS_WITH_DAILY : SELECT_COLUMNS
      queryResult = await queryCharacter(fallbackColumns)
      data = queryResult.data
      error = queryResult.error
      if (isMissingCompanionColumnError(error)) {
        companionAvailable = false
        queryResult = await queryCharacter(SELECT_COLUMNS)
        data = queryResult.data
        error = queryResult.error
      }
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

    const candidate = buildCandidate(data as Record<string, any>, dailyTrackingAvailable, companionAvailable)

    const result = await processCharacter(candidate, supabase)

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
  // Small batches: each candidate does an anti-conflict read + simulate + write.
  // Cloudflare Pages Functions have a tight wall-clock budget; processing 500 at
  // once made the endpoint hang (0-byte timeout) so cron never granted offline XP.
  // Cron-job.org runs every minute — 25/run catches up without exceeding the limit.
  const cronLimit = 25
  const cronBatchSize = 5
  const cutoff = new Date(Date.now() - IDLE_WINDOW_MS).toISOString()
  const queryIdle = (columns: string) => supabase
    .from('characters')
    .select(columns)
    .or(`last_idle_check.is.null,last_idle_check.lt.${cutoff}`)
    .is('pending_fight', null)
    .limit(cronLimit)

  const isMissingCompanionColumnError = (err: { code?: string; message?: string } | null | undefined): boolean =>
    Boolean(err && (err.code === 'PGRST204' || err.code === '42703') && /companion/.test(err.message ?? ''))

  let dailyTrackingAvailable = true
  let companionAvailable = true
  let queryResult = await queryIdle(SELECT_COLUMNS_WITH_COMPANION)
  let data = queryResult.data
  let error = queryResult.error
  if (isMissingCompanionColumnError(error)) {
    companionAvailable = false
    queryResult = await queryIdle(SELECT_COLUMNS_WITH_DAILY)
    data = queryResult.data
    error = queryResult.error
  }
  if (error && isMissingDailyEssenceColumn(error)) {
    dailyTrackingAvailable = false
    const fallbackColumns = companionAvailable ? SELECT_COLUMNS_WITH_DAILY : SELECT_COLUMNS
    queryResult = await queryIdle(fallbackColumns)
    data = queryResult.data
    error = queryResult.error
    if (isMissingCompanionColumnError(error)) {
      companionAvailable = false
      queryResult = await queryIdle(SELECT_COLUMNS)
      data = queryResult.data
      error = queryResult.error
    }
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
    buildCandidate(row, dailyTrackingAvailable, companionAvailable),
  )

  let processed = 0
  for (let i = 0; i < candidates.length; i += cronBatchSize) {
    const batch = candidates.slice(i, i + cronBatchSize)
    await Promise.all(batch.map(c => processCharacter(c, supabase)))
    processed += batch.length
  }

  res.writeHead(200, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify({ processed, batch_limit: cronLimit }))
}
