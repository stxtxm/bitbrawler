// === MASTER base (linear) ===
export const PASS_SEASON_DAYS = 14
export const PASS_BUFFER_DAYS = 2
export const PASS_SEASON_CYCLE_DAYS = PASS_SEASON_DAYS + PASS_BUFFER_DAYS
export const PASS_MAX_LEVEL = 30
export const PASS_XP_PER_LEVEL = 100

export const PASS_XP_PER_FIGHT = 10
export const PASS_XP_PER_FORGE = 5
export const PASS_XP_PER_IDLE_CLAIM = 15

export type PassRewardType = 'essence' | 'reroll' | 'pity' | 'biome_token' | 'skin' | 'palette' | 'frame'

export interface PassReward {
  level: number
  type: PassRewardType
  amount?: number
  label: string
}

export const PASS_REWARDS: PassReward[] = [
  { level: 1, type: 'essence', amount: 5, label: '5 Essence' },
  { level: 2, type: 'essence', amount: 10, label: '10 Essence' },
  { level: 3, type: 'reroll', amount: 1, label: 'Reroll Shop' },
  { level: 4, type: 'essence', amount: 5, label: '5 Essence' },
  { level: 5, type: 'pity', amount: 2, label: 'Pity -2' },
  { level: 6, type: 'essence', amount: 15, label: '15 Essence' },
  { level: 7, type: 'essence', amount: 10, label: '10 Essence' },
  { level: 8, type: 'reroll', amount: 1, label: 'Reroll Shop' },
  { level: 9, type: 'essence', amount: 15, label: '15 Essence' },
  { level: 10, type: 'biome_token', amount: 1, label: 'Biome Token' },
  { level: 11, type: 'essence', amount: 5, label: '5 Essence' },
  { level: 12, type: 'pity', amount: 2, label: 'Pity -2' },
  { level: 13, type: 'essence', amount: 10, label: '10 Essence' },
  { level: 14, type: 'reroll', amount: 1, label: 'Reroll Shop' },
  { level: 15, type: 'essence', amount: 15, label: '15 Essence' },
  { level: 16, type: 'essence', amount: 5, label: '5 Essence' },
  { level: 17, type: 'pity', amount: 2, label: 'Pity -2' },
  { level: 18, type: 'essence', amount: 10, label: '10 Essence' },
  { level: 19, type: 'reroll', amount: 1, label: 'Reroll Shop' },
  { level: 20, type: 'biome_token', amount: 1, label: 'Biome Token' },
  { level: 21, type: 'essence', amount: 10, label: '10 Essence' },
  { level: 22, type: 'essence', amount: 15, label: '15 Essence' },
  { level: 23, type: 'reroll', amount: 1, label: 'Reroll Shop' },
  { level: 24, type: 'pity', amount: 2, label: 'Pity -2' },
  { level: 25, type: 'skin', amount: 1, label: 'Skin saisonnier' },
  { level: 26, type: 'essence', amount: 10, label: '10 Essence' },
  { level: 27, type: 'palette', amount: 1, label: 'Palette saisonnière' },
  { level: 28, type: 'essence', amount: 15, label: '15 Essence' },
  { level: 29, type: 'pity', amount: 2, label: 'Pity -2' },
  { level: 30, type: 'frame', amount: 1, label: 'Cadre saisonnier' },
]

export function getPassThreshold(level: number): number {
  if (level <= 0) return 0
  if (level > PASS_MAX_LEVEL) return PASS_MAX_LEVEL * PASS_XP_PER_LEVEL
  return level * PASS_XP_PER_LEVEL
}

export function getPassLevel(xp: number): number {
  if (!Number.isFinite(xp) || xp <= 0) return 0
  const lvl = Math.floor(xp / PASS_XP_PER_LEVEL)
  return Math.min(lvl, PASS_MAX_LEVEL)
}

export function getPassRewards(level: number): PassReward | null {
  if (!Number.isInteger(level) || level < 1 || level > PASS_MAX_LEVEL) return null
  return PASS_REWARDS.find(r => r.level === level) ?? null
}

export function getPassProgress(xp: number): { level: number; xpIntoLevel: number; xpForNext: number; percent: number } {
  const level = getPassLevel(xp)
  const xpIntoLevel = Math.max(0, xp - level * PASS_XP_PER_LEVEL)
  const isMax = level >= PASS_MAX_LEVEL
  const xpForNext = isMax ? 0 : PASS_XP_PER_LEVEL - xpIntoLevel
  const percent = isMax ? 100 : Math.min(100, Math.max(0, (xpIntoLevel / PASS_XP_PER_LEVEL) * 100))
  return { level, xpIntoLevel, xpForNext, percent }
}

export function canClaimPassReward(level: number, xp: number, claimed: number[]): boolean {
  if (!Number.isInteger(level) || level < 1 || level > PASS_MAX_LEVEL) return false
  if (claimed.includes(level)) return false
  return getPassLevel(xp) >= level
}

export function getClaimableRewards(xp: number, claimed: number[]): PassReward[] {
  const lvl = getPassLevel(xp)
  return PASS_REWARDS.filter(r => r.level <= lvl && !claimed.includes(r.level))
}

// === PR #951 additions (progressive tiers) ===
export interface PassTier {
  level: number
  xpRequired: number
  reward: { type: PassRewardType; amount: number }
}

export const SEASONAL_PASS_TIERS: PassTier[] = [
  { level: 1, xpRequired: 10, reward: { type: 'essence', amount: 5 } },
  { level: 2, xpRequired: 21, reward: { type: 'essence', amount: 10 } },
  { level: 3, xpRequired: 33, reward: { type: 'pity', amount: 2 } },
  { level: 4, xpRequired: 47, reward: { type: 'essence', amount: 5 } },
  { level: 5, xpRequired: 63, reward: { type: 'reroll', amount: 1 } },
  { level: 6, xpRequired: 79, reward: { type: 'essence', amount: 10 } },
  { level: 7, xpRequired: 97, reward: { type: 'essence', amount: 5 } },
  { level: 8, xpRequired: 117, reward: { type: 'pity', amount: 2 } },
  { level: 9, xpRequired: 138, reward: { type: 'essence', amount: 15 } },
  { level: 10, xpRequired: 160, reward: { type: 'biome_token', amount: 1 } },
  { level: 11, xpRequired: 184, reward: { type: 'essence', amount: 10 } },
  { level: 12, xpRequired: 209, reward: { type: 'reroll', amount: 1 } },
  { level: 13, xpRequired: 235, reward: { type: 'essence', amount: 10 } },
  { level: 14, xpRequired: 263, reward: { type: 'pity', amount: 2 } },
  { level: 15, xpRequired: 293, reward: { type: 'essence', amount: 15 } },
  { level: 16, xpRequired: 323, reward: { type: 'essence', amount: 10 } },
  { level: 17, xpRequired: 355, reward: { type: 'reroll', amount: 1 } },
  { level: 18, xpRequired: 389, reward: { type: 'pity', amount: 2 } },
  { level: 19, xpRequired: 424, reward: { type: 'essence', amount: 15 } },
  { level: 20, xpRequired: 460, reward: { type: 'biome_token', amount: 1 } },
  { level: 21, xpRequired: 498, reward: { type: 'essence', amount: 10 } },
  { level: 22, xpRequired: 537, reward: { type: 'skin', amount: 1 } },
  { level: 23, xpRequired: 577, reward: { type: 'pity', amount: 2 } },
  { level: 24, xpRequired: 619, reward: { type: 'essence', amount: 15 } },
  { level: 25, xpRequired: 663, reward: { type: 'palette', amount: 1 } },
  { level: 26, xpRequired: 707, reward: { type: 'reroll', amount: 1 } },
  { level: 27, xpRequired: 753, reward: { type: 'essence', amount: 10 } },
  { level: 28, xpRequired: 801, reward: { type: 'pity', amount: 2 } },
  { level: 29, xpRequired: 850, reward: { type: 'essence', amount: 15 } },
  { level: 30, xpRequired: 900, reward: { type: 'frame', amount: 1 } },
]

export const PASS_MAX_TIER = SEASONAL_PASS_TIERS.length
export const PASS_MAX_XP = SEASONAL_PASS_TIERS[SEASONAL_PASS_TIERS.length - 1].xpRequired

export interface PassPremiumReward {
  tier: number
  type: PassRewardType
  amount: number
  label: string
}

export const PASS_PREMIUM_REWARDS: PassPremiumReward[] = [
  { tier: 3, type: 'frame', amount: 1, label: 'Cadre Bronze' },
  { tier: 8, type: 'palette', amount: 1, label: 'Palette Braise' },
  { tier: 13, type: 'skin', amount: 1, label: 'Skin Forge Ardente' },
  { tier: 18, type: 'frame', amount: 1, label: 'Cadre Argent' },
  { tier: 24, type: 'palette', amount: 1, label: 'Palette Givre' },
  { tier: 30, type: 'skin', amount: 1, label: 'Skin Légendaire' },
]

export function getPassTierForXp(xp: number): number {
  let tier = 0
  for (const t of SEASONAL_PASS_TIERS) {
    if (xp >= t.xpRequired) tier = t.level
    else break
  }
  return tier
}

export function getPassTier(level: number): PassTier | undefined {
  return SEASONAL_PASS_TIERS.find(t => t.level === level)
}

export function getPassProgressPct(xp: number): number {
  if (xp <= 0) return 0
  if (xp >= PASS_MAX_XP) return 100
  return Math.min(100, Math.round((xp / PASS_MAX_XP) * 1000) / 10)
}

export function getNextTierXp(xp: number): number | null {
  for (const t of SEASONAL_PASS_TIERS) {
    if (xp < t.xpRequired) return t.xpRequired
  }
  return null
}

export function getXpToNextTier(xp: number): number {
  const next = getNextTierXp(xp)
  if (next === null) return 0
  return next - xp
}

export const PASS_XP_SOURCES = {
  fight: 50,
  forge: 15,
  idle: 10,
} as const

export interface PassSeasonTheme {
  id: string
  label: string
  accent: string
  background: string
  frame: string
}

export const PASS_SEASON_THEMES: PassSeasonTheme[] = [
  { id: 'ember-forge', label: 'Forge Ardente', accent: '#ff8a4c', background: '#2a1510', frame: '#ffc178' },
  { id: 'frost-vault', label: 'Coffre de Givre', accent: '#6fd3ff', background: '#0e1d2b', frame: '#b3e9ff' },
  { id: 'moss-sanctum', label: 'Sanctuaire de Mousse', accent: '#8ce07a', background: '#15220f', frame: '#c8f5a6' },
]

const PARIS_TIME_ZONE = 'Europe/Paris'
const DAY_MS = 86_400_000
const SEASONS_PER_YEAR = Math.ceil(365 / PASS_SEASON_CYCLE_DAYS)

function getParisDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: PARIS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const read = (type: string): number => Number(parts.find(p => p.type === type)?.value)
  return { year: read('year'), month: read('month'), day: read('day') }
}

function getParisDayOfYear(date: Date): { year: number; dayOfYear: number } {
  const { year, month, day } = getParisDateParts(date)
  const currentDay = Math.floor(Date.UTC(year, month - 1, day) / DAY_MS)
  const yearStartDay = Math.floor(Date.UTC(year, 0, 1) / DAY_MS)
  return { year, dayOfYear: currentDay - yearStartDay }
}

export function getSeasonId(date: Date = new Date()): string {
  const { year, dayOfYear } = getParisDayOfYear(date)
  const seasonNumber = Math.floor(dayOfYear / PASS_SEASON_CYCLE_DAYS) + 1
  return `${year}-S${String(seasonNumber).padStart(2, '0')}`
}

export function getMonthlySeasonId(date: Date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return `${year}-${month}`
}

export function getSeasonDay(date: Date = new Date()): number {
  const { dayOfYear } = getParisDayOfYear(date)
  return (dayOfYear % PASS_SEASON_CYCLE_DAYS) + 1
}

export function isSeasonBufferDay(date: Date = new Date()): boolean {
  return getSeasonDay(date) > PASS_SEASON_DAYS
}

export function getSeasonTheme(seasonId: string): PassSeasonTheme {
  const match = /^(\d{4})-S(\d{2})$/.exec(seasonId)
  if (!match) return PASS_SEASON_THEMES[0]
  const index = (Number(match[1]) * SEASONS_PER_YEAR + Number(match[2])) % PASS_SEASON_THEMES.length
  return PASS_SEASON_THEMES[index]
}
