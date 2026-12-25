import { parseDualXpSession, type DualXpSession } from './session'

export interface CharacterDualXpState extends DualXpSession {
  updatedAt?: number
}

type UnknownRecord = Record<string, unknown>

const XP_KEYS = ['activeXp', 'active_xp', 'passiveXp', 'passive_xp']

const SYNERGY_KEYS = [
  'comboStacks',
  'combo_stacks',
  'lastWinAt',
  'last_win_at',
  'winStreak',
  'win_streak',
  'harmonyElement',
  'harmony_element',
  'harmonyBonus',
  'harmony_bonus',
  'masteryScore',
  'mastery_score',
  'masteryFights',
  'mastery_fights',
]

function asRecord(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null
}

function parseJsonValue(value: unknown): unknown {
  if (typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function readNumber(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
  }
  return undefined
}

function readString(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === 'string') return value
  }
  return undefined
}

function hasDualXpSignal(record: UnknownRecord, nested: UnknownRecord | null): boolean {
  const sources = nested ? [record, nested] : [record]
  return sources.some((source) =>
    [...XP_KEYS, ...SYNERGY_KEYS, 'synergy', 'session', 'state'].some((key) => key in source),
  )
}

export function parseCharacterDualXp(value: unknown): CharacterDualXpState | undefined {
  const record = asRecord(parseJsonValue(value))
  if (!record) return undefined
  const nested = asRecord(record.session) ?? asRecord(record.state)
  if (!hasDualXpSignal(record, nested)) return undefined
  const source = nested ?? record
  const synergy = asRecord(source.synergy) ?? source
  const synergyNumber = (camel: string, snake: string): number | undefined =>
    readNumber(synergy[camel], synergy[snake], source[camel], source[snake])
  const normalized = {
    activeXp: readNumber(source.activeXp, source.active_xp),
    passiveXp: readNumber(source.passiveXp, source.passive_xp),
    synergy: {
      comboStacks: synergyNumber('comboStacks', 'combo_stacks'),
      lastWinAt: synergyNumber('lastWinAt', 'last_win_at'),
      winStreak: synergyNumber('winStreak', 'win_streak'),
      harmonyElement: readString(
        synergy.harmonyElement,
        synergy.harmony_element,
        source.harmonyElement,
        source.harmony_element,
      ),
      harmonyBonus: synergyNumber('harmonyBonus', 'harmony_bonus'),
      masteryScore: synergyNumber('masteryScore', 'mastery_score'),
      masteryFights: synergyNumber('masteryFights', 'mastery_fights'),
    },
  }
  const session = parseDualXpSession(normalized)
  const updatedAt = readNumber(
    record.updatedAt,
    record.updated_at,
    source.updatedAt,
    source.updated_at,
  )
  return updatedAt !== undefined && updatedAt >= 0
    ? { ...session, updatedAt: Math.floor(updatedAt) }
    : session
}

export function serializeCharacterDualXp(state: CharacterDualXpState): CharacterDualXpState {
  const session = parseDualXpSession(state)
  const updatedAt =
    typeof state.updatedAt === 'number' && Number.isFinite(state.updatedAt) && state.updatedAt >= 0
      ? Math.floor(state.updatedAt)
      : undefined
  return updatedAt !== undefined ? { ...session, updatedAt } : session
}

export function isEmptyDualXpState(state: DualXpSession): boolean {
  return (
    state.activeXp <= 0 &&
    state.passiveXp <= 0 &&
    state.synergy.winStreak <= 0 &&
    state.synergy.comboStacks <= 0 &&
    state.synergy.lastWinAt === null &&
    state.synergy.harmonyElement === null &&
    state.synergy.harmonyBonus <= 0 &&
    state.synergy.masteryScore <= 0 &&
    state.synergy.masteryFights <= 0
  )
}

export function mergeCharacterDualXp(
  first?: CharacterDualXpState | null,
  second?: CharacterDualXpState | null,
): CharacterDualXpState | undefined {
  const left = first ? parseCharacterDualXp(first) : undefined
  const right = second ? parseCharacterDualXp(second) : undefined
  if (!left) return right && !isEmptyDualXpState(right) ? right : undefined
  if (!right) return !isEmptyDualXpState(left) ? left : undefined
  const leftAt = left.updatedAt ?? 0
  const rightAt = right.updatedAt ?? 0
  if (leftAt !== rightAt) return rightAt > leftAt ? right : left
  if (isEmptyDualXpState(left) && !isEmptyDualXpState(right)) return right
  return left
}
