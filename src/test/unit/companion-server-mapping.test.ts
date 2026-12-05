import { describe, expect, it } from 'vitest'
import type { CharacterRow } from '../../config/supabase'
import type { Character } from '../../types/Character'
import {
  convertFromSupabase,
  convertToSupabase,
  isMissingCompanionColumn,
  omitCompanion,
  SERVER_MERGE_SELECT_COLUMNS,
} from '../../utils/supabaseUtils'
import {
  applyCompanionIdleXp,
  companionXpForLevel,
  isMissingCompanionColumn as isMissingCompanionColumnApi,
  totalCompanionXpForLevel,
} from '../../../api/idle-processor'

describe('companion server mapping', () => {
  const baseRow = {
    id: 'abc-123',
    created_at: '2026-01-01T00:00:00Z',
    name: 'Test Hero',
    gender: 'male',
    seed: 'seed123',
    level: 5,
    hp: 80,
    max_hp: 120,
    strength: 12,
    vitality: 10,
    dexterity: 8,
    luck: 6,
    intelligence: 14,
    focus: 11,
    experience: 450,
    wins: 7,
    losses: 3,
    fights_left: 2,
    last_fight_reset: 1700000000000,
    fight_history: [],
    fought_today: [],
    stat_points: 3,
    pending_fight: null,
    inventory: [],
    last_loot_roll: 0,
    lootbox_streak: 0,
    incoming_fight_history: [],
    is_bot: false,
    auto_mode: false,
    equipped_items: { weapon: null, armor: null, accessory: null },
    pve_fights_left: 5,
    last_idle_check: null,
    last_active: null,
    idle_streak: 0,
    idle_max_streak: 0,
    idle_total_kills: 0,
    idle_total_xp: 0,
    essence: 0,
    item_upgrades: null,
  } as CharacterRow

  it('includes companion in server merge select columns', () => {
    expect(SERVER_MERGE_SELECT_COLUMNS.split(',')).toContain('companion')
  })

  it('tolerates missing companion column in conversion from supabase', () => {
    expect(convertFromSupabase(baseRow).companion).toBeUndefined()
  })

  it('maps companion when present', () => {
    const row = { ...baseRow, companion: { id: 'GOBLIN', xp: 120, level: 2 } } as CharacterRow
    expect(convertFromSupabase(row).companion).toEqual({ id: 'GOBLIN', xp: 120, level: 2 })
  })

  it('omits companion from payload when undefined', () => {
    const payload = convertToSupabase({ name: 'Hero' } as Character)
    expect(payload).not.toHaveProperty('companion')
  })

  it('includes companion in payload when defined', () => {
    const payload = convertToSupabase({ name: 'Hero', companion: { id: 'SLIME', xp: 0, level: 1 } } as Character)
    expect(payload.companion).toEqual({ id: 'SLIME', xp: 0, level: 1 })
  })

  it('detects and strips missing companion column errors', () => {
    expect(isMissingCompanionColumn({ code: 'PGRST204', message: "Could not find the 'companion' column" })).toBe(true)
    expect(isMissingCompanionColumn({ code: '42703', message: 'column characters.companion does not exist' })).toBe(true)
    expect(isMissingCompanionColumnApi({ code: '42703', message: 'column characters.companion does not exist' })).toBe(true)
    expect(isMissingCompanionColumn(null)).toBe(false)
    const payload = { id: 'abc', companion: { id: 'GOBLIN', xp: 1 } }
    expect(omitCompanion(payload)).toEqual({ id: 'abc' })
  })
})

describe('companion idle xp mirror', () => {
  it('uses a deterministic xp curve', () => {
    expect(companionXpForLevel(1)).toBe(100)
    expect(totalCompanionXpForLevel(1)).toBe(0)
    expect(totalCompanionXpForLevel(2)).toBe(100)
  })

  it('credits idle xp and computes level', () => {
    const updated = applyCompanionIdleXp({ id: 'GOBLIN', xp: 0, level: 1 }, 150)
    expect(updated).toEqual({ id: 'GOBLIN', xp: 150, level: 2 })
  })

  it('keeps companion unchanged when missing', () => {
    expect(applyCompanionIdleXp(undefined, 100)).toBeUndefined()
  })
})
