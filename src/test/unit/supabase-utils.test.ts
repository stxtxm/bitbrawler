import { describe, it, expect } from 'vitest'
import {
  convertFromSupabase,
  convertToSupabase,
  getMissingOptionalColumn,
  isMissingAscensionColumn,
  isMissingMonsterCounterColumn,
  isMissingDailyEssenceClaimColumn,
  isMissingDualXpColumn,
  omitAscensionColumn,
  omitMonsterCounters,
  omitDailyEssenceClaim,
  omitDualXp,
  retryWithoutColumn,
  RANKINGS_SELECT_COLUMNS,
  MATCHMAKING_SELECT_COLUMNS,
  SERVER_MERGE_SELECT_COLUMNS,
  LEGACY_SERVER_MERGE_SELECT_COLUMNS,
} from '../../utils/supabaseUtils'
import { CharacterRow } from '../../config/supabase'
import { Character } from '../../types/Character'

describe('convertFromSupabase', () => {
  const row: CharacterRow = {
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
    fight_history: [{ opponentName: 'player1', won: true, date: 1700000000000 }],
    fought_today: ['opp-1', 'opp-2'],
    stat_points: 3,
    pending_fight: null,
    inventory: ['sword_01'],
    last_loot_roll: 1700000000000,
    lootbox_streak: 3,
    incoming_fight_history: [{ attackerName: 'player2', won: false, date: 1700000000000 }],
    is_bot: false,
    auto_mode: false,
    equipped_items: { weapon: 'rusty_sword', armor: null, accessory: null },
    pve_fights_left: 5,
    last_idle_check: null,
    last_active: null,
    idle_streak: 0,
    idle_max_streak: 0,
    idle_total_kills: 0,
    idle_total_xp: 0,
    essence: 0,
    item_upgrades: null,
  }

  it('maps all CharacterRow fields to Character correctly', () => {
    const char = convertFromSupabase(row)

    expect(char.name).toBe('Test Hero')
    expect(char.gender).toBe('male')
    expect(char.seed).toBe('seed123')
    expect(char.level).toBe(5)
    expect(char.hp).toBe(80)
    expect(char.maxHp).toBe(120)
    expect(char.strength).toBe(12)
    expect(char.vitality).toBe(10)
    expect(char.dexterity).toBe(8)
    expect(char.luck).toBe(6)
    expect(char.intelligence).toBe(14)
    expect(char.focus).toBe(11)
    expect(char.experience).toBe(450)
    expect(char.wins).toBe(7)
    expect(char.losses).toBe(3)
    expect(char.fightsLeft).toBe(2)
    expect(char.lastFightReset).toBe(1700000000000)
    expect(char.fightHistory).toEqual([{ opponentName: 'player1', won: true, date: 1700000000000 }])
    expect(char.foughtToday).toEqual(['opp-1', 'opp-2'])
    expect(char.statPoints).toBe(3)
    expect(char.pendingFight).toBeUndefined()
    expect(char.inventory).toEqual(['sword_01'])
    expect(char.lastLootRoll).toBe(1700000000000)
    expect(char.lootboxStreak).toBe(3)
    expect(char.incomingFightHistory).toEqual([{ attackerName: 'player2', won: false, date: 1700000000000 }])
    expect(char.isBot).toBe(false)
    expect(char.autoMode).toBe(false)
    expect(char.id).toBe('abc-123')
    expect(char.lastIdleCheck).toBe(0)
    expect(char.lastActive).toBe(0)
    expect(char.idleStreak).toBe(0)
    expect(char.idleMaxStreak).toBe(0)
    expect(char.idleTotalKills).toBe(0)
    expect(char.idleTotalXp).toBe(0)
  })

  it('maps essence and item_upgrades from CharacterRow to Character', () => {
    const rowWithEssence: CharacterRow = {
      ...row,
      essence: 42,
      item_upgrades: { sword_01: 2, armor_01: 1 },
    }
    const char = convertFromSupabase(rowWithEssence)

    expect(char.essence).toBe(42)
    expect(char.itemUpgrades).toEqual({ sword_01: 2, armor_01: 1 })
  })

  it('maps boss_progress from CharacterRow to Character (round-trip)', () => {
    const progress = {
      bossId: 'void_titan',
      attacksLeft: 3,
      lastAttackReset: 1700000000000,
      bossHp: 4200,
      bossMaxHp: 7008,
      bossLevel: 32,
      totalKills: 1,
      lastKillAt: 1700000000000,
      firstEncounterAt: 1699000000000,
    }
    const rowWithBoss: CharacterRow = { ...row, boss_progress: progress }
    const char = convertFromSupabase(rowWithBoss)

    expect(char.bossProgress).toEqual(progress)

    // Round-trip: the boss progress survives convertToSupabase unchanged.
    const roundTripped = convertToSupabase({ ...char, bossProgress: progress })
    expect(roundTripped.boss_progress).toEqual(progress)
  })

  it('defaults bossProgress to undefined when row has null', () => {
    const char = convertFromSupabase({ ...row, boss_progress: null })
    expect(char.bossProgress).toBeUndefined()
  })

  it('defaults essence to 0 and itemUpgrades to undefined when row has null/0', () => {
    const char = convertFromSupabase(row)

    expect(char.essence).toBe(0)
    expect(char.itemUpgrades).toBeUndefined()
  })

  it('maps lootbox_pity from CharacterRow to Character', () => {
    const char = convertFromSupabase({ ...row, lootbox_pity: 17 })
    expect(char.lootboxPityCount).toBe(17)
  })

  it('defaults lootboxPityCount to 0 when row has no lootbox_pity', () => {
    const char = convertFromSupabase(row)
    expect(char.lootboxPityCount).toBe(0)
  })

  it('maps monster counters from CharacterRow to Character', () => {
    const char = convertFromSupabase({
      ...row,
      monster_kills: { GOBLIN: 3, OGRE: 1 },
      monster_encounters: { GOBLIN: 5, OGRE: 2 },
    })

    expect(char.monsterKills).toEqual({ GOBLIN: 3, OGRE: 1 })
    expect(char.monsterEncounters).toEqual({ GOBLIN: 5, OGRE: 2 })
  })

  it('defaults monster counters to undefined when the columns are absent', () => {
    const char = convertFromSupabase(row)

    expect(char.monsterKills).toBeUndefined()
    expect(char.monsterEncounters).toBeUndefined()
  })

  it('handles a bot character correctly', () => {
    const botRow: CharacterRow = { ...row, is_bot: true, auto_mode: true, id: 'bot-1' }
    const char = convertFromSupabase(botRow)

    expect(char.isBot).toBe(true)
    expect(char.autoMode).toBe(true)
    expect(char.id).toBe('bot-1')
  })

  it('handles nullish optional fields', () => {
    const minimalRow: CharacterRow = {
      ...row,
      pending_fight: null,
      fight_history: [],
      fought_today: [],
      inventory: [],
      incoming_fight_history: [],
    }
    const char = convertFromSupabase(minimalRow)

    expect(char.pendingFight).toBeUndefined()
    expect(char.fightHistory).toEqual([])
    expect(char.inventory).toEqual([])
  })

  it('preserves fight history arrays', () => {
    const hist = [
      { opponentName: 'a', won: true, date: 1 },
      { opponentName: 'c', won: false, date: 2 },
    ]
    const incomingHist = [
      { attackerName: 'a', won: false, date: 1 },
      { attackerName: 'c', won: true, date: 2 },
    ]
    const rowWithHistory: CharacterRow = { ...row, fight_history: hist, incoming_fight_history: incomingHist }
    const char = convertFromSupabase(rowWithHistory)

    expect(char.fightHistory).toEqual(hist)
    expect(char.incomingFightHistory).toEqual(incomingHist)
  })

  it('converts last_active ISO timestamps to a finite number', () => {
    const iso = '2026-11-16T05:00:00.000Z'
    const char = convertFromSupabase({ ...row, last_active: iso, last_idle_check: iso })

    expect(typeof char.lastActive).toBe('number')
    expect(char.lastActive).toBe(Date.parse(iso))
    expect(Number.isFinite(Date.now() - (char.lastActive as number))).toBe(true)
    expect(char.lastIdleCheck).toBe(Date.parse(iso))
  })
})

describe('convertToSupabase', () => {
  const character: Character = {
    name: 'Test Hero',
    gender: 'male',
    seed: 'seed123',
    level: 5,
    hp: 80,
    maxHp: 120,
    strength: 12,
    vitality: 10,
    dexterity: 8,
    luck: 6,
    intelligence: 14,
    focus: 11,
    experience: 450,
    wins: 7,
    losses: 3,
    fightsLeft: 2,
    lastFightReset: 1700000000000,
    fightHistory: [{ date: 1700000000000, opponentName: 'player1', won: true }],
    foughtToday: ['opp-1'],
    statPoints: 3,
    pendingFight: undefined,
    inventory: ['sword_01'],
    lastLootRoll: 1700000000000,
    lootboxStreak: 5,
    incomingFightHistory: [{ date: 1700000000000, attackerName: 'player2', won: false }],
    isBot: false,
    autoMode: true,
    equippedItems: { weapon: 'rusty_sword', armor: null, accessory: null },
    id: 'abc-123',
    lastIdleCheck: 0,
    lastActive: 0,
    idleStreak: 0,
    idleMaxStreak: 0,
    idleTotalKills: 0,
    idleTotalXp: 0,
  }

  it('maps all Character fields to CharacterRow correctly', () => {
    const row = convertToSupabase(character)

    expect(row.name).toBe('Test Hero')
    expect(row.gender).toBe('male')
    expect(row.seed).toBe('seed123')
    expect(row.level).toBe(5)
    expect(row.hp).toBe(80)
    expect(row.max_hp).toBe(120)
    expect(row.strength).toBe(12)
    expect(row.vitality).toBe(10)
    expect(row.dexterity).toBe(8)
    expect(row.luck).toBe(6)
    expect(row.intelligence).toBe(14)
    expect(row.focus).toBe(11)
    expect(row.experience).toBe(450)
    expect(row.wins).toBe(7)
    expect(row.losses).toBe(3)
    expect(row.fights_left).toBe(2)
    expect(row.last_fight_reset).toBe(1700000000000)
    expect(row.fight_history).toEqual([{ date: 1700000000000, opponentName: 'player1', won: true }])
    expect(row.fought_today).toEqual(['opp-1'])
    expect(row.stat_points).toBe(3)
    expect(row.pending_fight).toBeNull()
    expect(row.inventory).toEqual(['sword_01'])
    expect(row.last_loot_roll).toBe(1700000000000)
    expect(row.lootbox_streak).toBe(5)
    expect(row.incoming_fight_history).toEqual([{ date: 1700000000000, attackerName: 'player2', won: false }])
    expect(row.is_bot).toBe(false)
    expect(row.auto_mode).toBe(true)
    expect(row.idle_streak).toBe(0)
    expect(row.idle_max_streak).toBe(0)
    expect(row.idle_total_kills).toBe(0)
    expect(row.idle_total_xp).toBe(0)
  })

  it('maps essence and item_upgrades from Character to CharacterRow', () => {
    const charWithEssence: Character = {
      ...character,
      essence: 137,
      itemUpgrades: { axe_01: 5, shield_01: 3 },
    }
    const row = convertToSupabase(charWithEssence)

    expect(row.essence).toBe(137)
    expect(row.item_upgrades).toEqual({ axe_01: 5, shield_01: 3 })
  })

  it('omits essence and item_upgrades when not set on Character', () => {
    const row = convertToSupabase(character)

    expect(row.essence).toBeUndefined()
    expect(row.item_upgrades).toBeUndefined()
  })

  it('omits boss_progress when not set on Character (never nulls server data)', () => {
    const row = convertToSupabase(character)
    expect(row.boss_progress).toBeUndefined()
  })

  it('maps monster counters to monster_kills and monster_encounters', () => {
    const row = convertToSupabase({
      ...character,
      monsterKills: { GOBLIN: 3, OGRE: 1 },
      monsterEncounters: { GOBLIN: 5, OGRE: 2 },
    })

    expect(row.monster_kills).toEqual({ GOBLIN: 3, OGRE: 1 })
    expect(row.monster_encounters).toEqual({ GOBLIN: 5, OGRE: 2 })
  })

  it('omits monster counters when not set on Character (never nulls server data)', () => {
    const row = convertToSupabase(character)

    expect(row.monster_kills).toBeUndefined()
    expect(row.monster_encounters).toBeUndefined()
  })

  it('omits lootbox_pity in the default sync path (column may not exist yet)', () => {
    const row = convertToSupabase({ ...character, lootboxPityCount: 23 })
    expect(row.lootbox_pity).toBeUndefined()
  })

  it('emits lootbox_pity only when explicitly requested via fields', () => {
    const row = convertToSupabase({ ...character, lootboxPityCount: 23 }, ['lootbox_pity'])
    expect(row.lootbox_pity).toBe(23)
  })

  it('defaults lootbox_pity to 0 when requested but not set', () => {
    const row = convertToSupabase(character, ['lootbox_pity'])
    expect(row.lootbox_pity).toBe(0)
  })

  it('fills default values for missing optional fields', () => {
    const minimal: Character = {
      name: 'Min',
      gender: 'female',
      seed: 's',
      level: 1,
      hp: 100,
      maxHp: 100,
      strength: 5,
      vitality: 5,
      dexterity: 5,
      luck: 5,
      intelligence: 5,
      focus: undefined as any,
      experience: undefined as any,
      wins: undefined as any,
      losses: undefined as any,
      fightsLeft: undefined as any,
      lastFightReset: undefined as any,
      fightHistory: undefined as any,
      foughtToday: undefined as any,
      statPoints: undefined as any,
      pendingFight: undefined as any,
      inventory: undefined as any,
      lastLootRoll: undefined as any,
      lootboxStreak: undefined as any,
      incomingFightHistory: undefined as any,
      isBot: undefined as any,
      autoMode: undefined as any,
      equippedItems: undefined as any,
      lastIdleCheck: undefined as any,
      lastActive: undefined as any,
      idleStreak: undefined as any,
      idleMaxStreak: undefined as any,
      idleTotalKills: undefined as any,
      idleTotalXp: undefined as any,
      id: 'x',
    }

    const row = convertToSupabase(minimal)
    expect(row.focus).toBe(10)
    expect(row.experience).toBe(0)
    expect(row.wins).toBe(0)
    expect(row.losses).toBe(0)
    expect(row.fights_left).toBe(5)
    expect(row.fight_history).toEqual([])
    expect(row.fought_today).toEqual([])
    expect(row.stat_points).toBe(0)
    expect(row.pending_fight).toBeNull()
    expect(row.inventory).toEqual([])
    expect(row.last_loot_roll).toBe(0)
    expect(row.lootbox_streak).toBe(0)
    expect(row.incoming_fight_history).toEqual([])
    expect(row.is_bot).toBe(false)
    expect(row.auto_mode).toBe(false)
    expect(row.idle_streak).toBe(0)
    expect(row.idle_max_streak).toBe(0)
    expect(row.idle_total_kills).toBe(0)
    expect(row.idle_total_xp).toBe(0)
  })

  it('handles bot character correctly', () => {
    const botChar: Character = { ...character, isBot: true }
    const row = convertToSupabase(botChar)
    expect(row.is_bot).toBe(true)
    // auto_mode should remain whatever the character has (the base character has autoMode: true)
    expect(row.auto_mode).toBe(true)
  })

  it('maps autoMode ON with isBot true (unified state)', () => {
    const autoChar: Character = { ...character, autoMode: true, isBot: true }
    const row = convertToSupabase(autoChar)
    expect(row.is_bot).toBe(true)
    expect(row.auto_mode).toBe(true)
  })

  it('maps autoMode OFF with isBot false (unified state)', () => {
    const manualChar: Character = { ...character, autoMode: false, isBot: false }
    const row = convertToSupabase(manualChar)
    expect(row.is_bot).toBe(false)
    expect(row.auto_mode).toBe(false)
  })
})

describe('Supabase egress projections', () => {
  void RANKINGS_SELECT_COLUMNS
  void MATCHMAKING_SELECT_COLUMNS

  it('rankings only fetches display columns (name, seed, gender, level, id)', () => {
    expect(RANKINGS_SELECT_COLUMNS).toBe('id,name,gender,seed,level,appearance')
  })

  it('rankings projection excludes heavy payload columns', () => {
    const heavy = ['fight_history', 'incoming_fight_history', 'inventory', 'medal_progress', 'item_upgrades', 'boss_progress', 'push_endpoint', 'push_keys']
    for (const col of heavy) {
      expect(RANKINGS_SELECT_COLUMNS).not.toContain(col)
    }
  })

  it('matchmaking projection includes combat-critical stats', () => {
    const cols = MATCHMAKING_SELECT_COLUMNS.split(',')
    for (const col of ['id', 'name', 'gender', 'seed', 'appearance', 'level', 'hp', 'max_hp', 'is_bot', 'strength', 'vitality', 'dexterity', 'luck', 'intelligence', 'focus', 'equipped_items']) {
      expect(cols).toContain(col)
    }
  })

  it('matchmaking projection excludes heavy payload columns', () => {
    const heavy = ['fight_history', 'incoming_fight_history', 'inventory', 'medal_progress', 'boss_progress', 'push_endpoint', 'push_keys', 'experience', 'wins', 'losses']
    const cols = MATCHMAKING_SELECT_COLUMNS.split(',')
    for (const col of heavy) {
      expect(cols).not.toContain(col)
    }
  })

  it('matchmaking projection includes item_upgrades (combat-critical upgrades)', () => {
    expect(MATCHMAKING_SELECT_COLUMNS.split(',')).toContain('item_upgrades')
  })
})

describe('monster counter persistence fallback', () => {
  it('requests monster counters in the server merge projection', () => {
    const cols = SERVER_MERGE_SELECT_COLUMNS.split(',')
    expect(cols).toContain('monster_kills')
    expect(cols).toContain('monster_encounters')
    expect(cols).toEqual(expect.arrayContaining(LEGACY_SERVER_MERGE_SELECT_COLUMNS.split(',')))
  })

  it('detects a missing monster counter column from PostgREST errors', () => {
    expect(
      isMissingMonsterCounterColumn({
        code: 'PGRST204',
        message: "Could not find the 'monster_encounters' column of 'characters' in the schema cache",
      }),
    ).toBe(true)
    expect(
      isMissingMonsterCounterColumn({
        code: '42703',
        message: 'column characters.monster_kills does not exist',
      }),
    ).toBe(true)
    expect(isMissingMonsterCounterColumn({ code: 'PGRST116', message: 'no rows returned' })).toBe(false)
    expect(isMissingMonsterCounterColumn(null)).toBe(false)
  })

  it('strips monster counters from a payload without mutating the source', () => {
    const payload = {
      id: 'abc-123',
      monster_kills: { GOBLIN: 1 },
      monster_encounters: { GOBLIN: 2 },
    }
    const stripped = omitMonsterCounters(payload)

    expect(stripped).toEqual({ id: 'abc-123' })
    expect(payload).toEqual({
      id: 'abc-123',
      monster_kills: { GOBLIN: 1 },
      monster_encounters: { GOBLIN: 2 },
    })
  })
})

describe('daily essence claim persistence fallback', () => {
  it('requests the daily claim in the server merge projection', () => {
    expect(SERVER_MERGE_SELECT_COLUMNS.split(',')).toContain('last_daily_essence_claim')
  })

  it('detects a missing daily claim column from PostgREST errors', () => {
    expect(
      isMissingDailyEssenceClaimColumn({
        code: 'PGRST204',
        message: "Could not find the 'last_daily_essence_claim' column of 'characters' in the schema cache",
      }),
    ).toBe(true)
    expect(
      isMissingDailyEssenceClaimColumn({
        code: '42703',
        message: 'column characters.last_daily_essence_claim does not exist',
      }),
    ).toBe(true)
    expect(
      isMissingDailyEssenceClaimColumn({
        code: '42703',
        message: 'column characters.monster_kills does not exist',
      }),
    ).toBe(false)
    expect(isMissingDailyEssenceClaimColumn(null)).toBe(false)
  })

  it('strips the daily claim from a payload without mutating the source', () => {
    const payload = { id: 'abc-123', last_daily_essence_claim: '2026-11-20' }
    const stripped = omitDailyEssenceClaim(payload)

    expect(stripped).toEqual({ id: 'abc-123' })
    expect(payload).toEqual({ id: 'abc-123', last_daily_essence_claim: '2026-11-20' })
  })
})

describe('daily claim conversion', () => {
  const baseRow = { id: 'x', name: 'Hero', gender: 'male', seed: 's' } as unknown as CharacterRow

  it('distinguishes a missing column from an explicit null claim', () => {
    expect(convertFromSupabase(baseRow).lastDailyEssenceClaim).toBeUndefined()
    expect(
      convertFromSupabase({ ...baseRow, last_daily_essence_claim: null }).lastDailyEssenceClaim,
    ).toBeNull()
    expect(
      convertFromSupabase({ ...baseRow, last_daily_essence_claim: '2026-11-20' }).lastDailyEssenceClaim,
    ).toBe('2026-11-20')
  })

  it('omits the claim when the local character never saw the column', () => {
    const payload = convertToSupabase({ lastDailyEssenceClaim: undefined } as Character)
    expect(payload).not.toHaveProperty('last_daily_essence_claim')
  })

  it('persists an explicit claim day', () => {
    const payload = convertToSupabase({ lastDailyEssenceClaim: '2026-11-20' } as Character)
    expect(payload.last_daily_essence_claim).toBe('2026-11-20')
  })
})

describe('crew fields conversion', () => {
  const baseRow = { id: 'x', name: 'Hero', gender: 'male', seed: 's' } as unknown as CharacterRow

  it('maps crew_id and crew_contrib from row to character', () => {
    const char = convertFromSupabase({ ...baseRow, crew_id: 'crew-42', crew_contrib: 12.5 })

    expect(char.crewId).toBe('crew-42')
    expect(char.crewContrib).toBe(12.5)
  })

  it('leaves crew fields undefined when the columns are absent', () => {
    const char = convertFromSupabase(baseRow)

    expect(char.crewId).toBeUndefined()
    expect(char.crewContrib).toBeUndefined()
  })

  it('treats null crew columns as no crew', () => {
    const char = convertFromSupabase({ ...baseRow, crew_id: null, crew_contrib: null })

    expect(char.crewId).toBeUndefined()
    expect(char.crewContrib).toBeUndefined()
  })

  it('round-trips crew fields through convertToSupabase', () => {
    const char = convertFromSupabase({ ...baseRow, crew_id: 'crew-42', crew_contrib: 12.5 })
    const payload = convertToSupabase(char)

    expect(payload.crew_id).toBe('crew-42')
    expect(payload.crew_contrib).toBe(12.5)
  })

  it('keeps a zero contribution', () => {
    const payload = convertToSupabase({ crewContrib: 0 } as Character)

    expect(payload.crew_contrib).toBe(0)
  })

  it('omits crew fields when undefined (never overwrites server data)', () => {
    const payload = convertToSupabase({ name: 'Hero' } as Character)

    expect(payload).not.toHaveProperty('crew_id')
    expect(payload).not.toHaveProperty('crew_contrib')
  })

  it('never writes null crew fields', () => {
    const payload = convertToSupabase({ crewId: null, crewContrib: null } as Character)

    expect(payload).not.toHaveProperty('crew_id')
    expect(payload).not.toHaveProperty('crew_contrib')
  })
})

describe('Pixel Rebirth fields conversion', () => {
  const baseRow = { id: 'x', name: 'Hero', gender: 'male', seed: 's' } as unknown as CharacterRow

  it('maps rebirth_count and soul_embers from row to character', () => {
    const char = convertFromSupabase({ ...baseRow, rebirth_count: 3, soul_embers: 125.5 })

    expect(char.rebirthCount).toBe(3)
    expect(char.soulEmbers).toBe(125.5)
  })

  it('defaults rebirth fields to 0 on a pre-migration row (no undefined/NaN)', () => {
    const char = convertFromSupabase(baseRow)

    expect(char.rebirthCount).toBe(0)
    expect(char.soulEmbers).toBe(0)
    expect(Number.isNaN(char.soulEmbers)).toBe(false)
  })

  it('defaults rebirth fields to 0 when the columns are null', () => {
    const char = convertFromSupabase({ ...baseRow, rebirth_count: null, soul_embers: null })

    expect(char.rebirthCount).toBe(0)
    expect(char.soulEmbers).toBe(0)
  })

  it('round-trips rebirth fields through convertToSupabase', () => {
    const char = convertFromSupabase({ ...baseRow, rebirth_count: 2, soul_embers: 40 })
    const payload = convertToSupabase(char)

    expect(payload.rebirth_count).toBe(2)
    expect(payload.soul_embers).toBe(40)
  })

  it('round-trips a pre-migration row back to 0 columns', () => {
    const char = convertFromSupabase(baseRow)
    const payload = convertToSupabase(char)

    expect(payload.rebirth_count).toBe(0)
    expect(payload.soul_embers).toBe(0)
  })

  it('omits rebirth columns when the character fields are undefined (never nulls server data)', () => {
    const payload = convertToSupabase({ name: 'Hero' } as Character)

    expect(payload).not.toHaveProperty('rebirth_count')
    expect(payload).not.toHaveProperty('soul_embers')
  })

  it('keeps explicit zero values', () => {
    const payload = convertToSupabase({ rebirthCount: 0, soulEmbers: 0 } as Character)

    expect(payload.rebirth_count).toBe(0)
    expect(payload.soul_embers).toBe(0)
  })

  it('drops rebirth columns when a field projection excludes them', () => {
    const payload = convertToSupabase(
      { name: 'Hero', rebirthCount: 4, soulEmbers: 80 } as Character,
      ['name'],
    )

    expect(payload).not.toHaveProperty('rebirth_count')
    expect(payload).not.toHaveProperty('soul_embers')
  })
})

describe('ascension level conversion', () => {
  const baseRow = { id: 'x', name: 'Hero', gender: 'male', seed: 's' } as unknown as CharacterRow

  it('defaults ascensionLevel to 0 when column is missing', () => {
    expect(convertFromSupabase(baseRow).ascensionLevel).toBe(0)
  })

  it('maps ascension_level from row to character', () => {
    expect(convertFromSupabase({ ...baseRow, ascension_level: 3 }).ascensionLevel).toBe(3)
  })

  it('defaults ascensionLevel to 0 when row value is null', () => {
    expect(convertFromSupabase({ ...baseRow, ascension_level: null }).ascensionLevel).toBe(0)
  })

  it('omits ascension_level when character field is undefined', () => {
    const payload = convertToSupabase({ ascensionLevel: undefined } as Character)
    expect(payload).not.toHaveProperty('ascension_level')
  })

  it('persists ascension_level when character field is defined', () => {
    const payload = convertToSupabase({ ascensionLevel: 7 } as Character)
    expect(payload.ascension_level).toBe(7)
  })
})

describe('optional column write resilience', () => {
  const pgrst204 = (column: string) => ({
    code: 'PGRST204',
    message: `Could not find the '${column}' column of 'characters' in the schema cache`,
  })

  it('detects a missing ascension_level column from PGRST204 and 42703', () => {
    expect(isMissingAscensionColumn(pgrst204('ascension_level'))).toBe(true)
    expect(
      isMissingAscensionColumn({
        code: '42703',
        message: 'column characters.ascension_level does not exist',
      }),
    ).toBe(true)
  })

  it('ignores other columns, other error codes and empty errors', () => {
    expect(isMissingAscensionColumn(pgrst204('appearance'))).toBe(false)
    expect(isMissingAscensionColumn({ code: 'PGRST116', message: 'ascension_level' })).toBe(false)
    expect(isMissingAscensionColumn(null)).toBe(false)
    expect(isMissingAscensionColumn(undefined)).toBe(false)
  })

  it('strips ascension_level without mutating the source or other fields', () => {
    const payload = { id: 'abc-123', name: 'Hero', level: 5, ascension_level: 3 }
    const stripped = omitAscensionColumn(payload)

    expect(stripped).toEqual({ id: 'abc-123', name: 'Hero', level: 5 })
    expect(payload).toEqual({ id: 'abc-123', name: 'Hero', level: 5, ascension_level: 3 })
  })

  it('resolves the missing optional column generically', () => {
    expect(getMissingOptionalColumn(pgrst204('ascension_level'))).toBe('ascension_level')
    expect(getMissingOptionalColumn(pgrst204('appearance'))).toBe('appearance')
    expect(
      getMissingOptionalColumn({ code: '42703', message: 'column characters.companion does not exist' }),
    ).toBe('companion')
  })

  it('resolves double-quoted column names from PostgreSQL 42703 errors', () => {
    expect(
      getMissingOptionalColumn({ code: '42703', message: 'column "ascension_level" does not exist' }),
    ).toBe('ascension_level')
    expect(
      getMissingOptionalColumn({ code: '42703', message: 'column characters."appearance" does not exist' }),
    ).toBe('appearance')
    const retry = retryWithoutColumn(
      { id: 'abc', ascension_level: 2 },
      { code: '42703', message: 'column "ascension_level" does not exist' },
    )
    expect(retry?.column).toBe('ascension_level')
    expect(retry?.payload).toEqual({ id: 'abc' })
  })

  it('never treats a required column as optional', () => {
    for (const column of ['name', 'seed', 'level', 'hp', 'experience', 'vitality']) {
      expect(getMissingOptionalColumn(pgrst204(column))).toBeNull()
      expect(retryWithoutColumn({ id: 'abc', [column]: 1 }, pgrst204(column))).toBeNull()
    }
  })

  it('returns a payload without the missing optional column', () => {
    const retry = retryWithoutColumn(
      { id: 'abc-123', name: 'Hero', ascension_level: 4, companion: null },
      pgrst204('ascension_level'),
    )

    expect(retry?.column).toBe('ascension_level')
    expect(retry?.payload).toEqual({ id: 'abc-123', name: 'Hero', companion: null })
  })

  it('returns null when the column is already absent from the payload', () => {
    expect(retryWithoutColumn({ id: 'abc-123', name: 'Hero' }, pgrst204('ascension_level'))).toBeNull()
  })

  it('returns null on an unrelated error', () => {
    expect(
      retryWithoutColumn({ id: 'abc', ascension_level: 1 }, { code: 'PGRST116', message: 'no rows' }),
    ).toBeNull()
  })
})

describe('build presets conversion', () => {
  const baseRow = { id: 'x', name: 'Hero', gender: 'male', seed: 's' } as unknown as CharacterRow
  const character = { name: 'Hero', gender: 'male', seed: 's' } as Character
  const preset = {
    id: 'preset-0',
    name: 'PvP',
    equippedItems: { weapon: 'flint_knife', armor: null, accessory: 'mana_ring' },
  }

  it('defaults buildPresets to an empty array when the column is absent', () => {
    expect(convertFromSupabase(baseRow).buildPresets).toEqual([])
  })

  it('defaults buildPresets to an empty array when the column is null', () => {
    expect(convertFromSupabase({ ...baseRow, build_presets: null }).buildPresets).toEqual([])
  })

  it('maps valid build presets from row to character', () => {
    const char = convertFromSupabase({ ...baseRow, build_presets: [preset] })

    expect(char.buildPresets).toEqual([preset])
  })

  it('keeps at most three presets', () => {
    const many = Array.from({ length: 5 }, (_, index) => ({ ...preset, id: `preset-${index}` }))
    const char = convertFromSupabase({ ...baseRow, build_presets: many })

    expect(char.buildPresets).toHaveLength(3)
    expect(char.buildPresets?.map((entry) => entry.id)).toEqual(['preset-0', 'preset-1', 'preset-2'])
  })

  it('drops invalid entries and unknown slot ids', () => {
    const char = convertFromSupabase({
      ...baseRow,
      build_presets: [
        null,
        42,
        { id: 'no-name', equippedItems: {} },
        { id: 'bad-items', name: 'Bad', equippedItems: 'nope' },
        {
          id: 'valid',
          name: 'Valid',
          equippedItems: { weapon: 'sword', helmet: 'unknown', armor: 7, accessory: 'ring' },
        },
      ] as unknown as CharacterRow['build_presets'],
    })

    expect(char.buildPresets).toEqual([
      { id: 'valid', name: 'Valid', equippedItems: { weapon: 'sword', armor: null, accessory: 'ring' } },
    ])
  })

  it('never throws on a non-array payload', () => {
    const char = convertFromSupabase({ ...baseRow, build_presets: { nope: true } as unknown as CharacterRow['build_presets'] })

    expect(char.buildPresets).toEqual([])
  })

  it('writes build_presets when the character has presets', () => {
    const row = convertToSupabase({ ...character, buildPresets: [preset] })

    expect(row.build_presets).toEqual([preset])
  })

  it('writes an explicit empty list (defined is not undefined)', () => {
    const row = convertToSupabase({ ...character, buildPresets: [] })

    expect(row.build_presets).toEqual([])
  })

  it('omits build_presets when undefined (never nulls server data)', () => {
    const row = convertToSupabase(character)

    expect(row).not.toHaveProperty('build_presets')
  })

  it('round-trips presets through both converters', () => {
    const char = convertFromSupabase({ ...baseRow, build_presets: [preset] })

    expect(convertToSupabase(char).build_presets).toEqual([preset])
  })
})

describe('dual XP persistence', () => {
  const baseRow = { id: 'x', name: 'Hero', gender: 'male', seed: 's' } as unknown as CharacterRow
  const character = { name: 'Hero', gender: 'male', seed: 's' } as Character
  const persisted = {
    activeXp: 320,
    passiveXp: 45,
    synergy: {
      comboStacks: 2,
      lastWinAt: 1700000000000,
      winStreak: 3,
      harmonyElement: 'fire' as const,
      harmonyBonus: 0.1,
      masteryScore: 0.25,
      masteryFights: 4,
    },
    updatedAt: 1700000001000,
  }

  it('maps dual_xp from CharacterRow to Character', () => {
    const char = convertFromSupabase({ ...baseRow, dual_xp: persisted })

    expect(char.dualXp).toEqual(persisted)
  })

  it('leaves dualXp undefined when the column is absent, null or malformed', () => {
    expect(convertFromSupabase(baseRow).dualXp).toBeUndefined()
    expect(convertFromSupabase({ ...baseRow, dual_xp: null }).dualXp).toBeUndefined()
    expect(
      convertFromSupabase({ ...baseRow, dual_xp: 'garbage' as unknown as CharacterRow['dual_xp'] })
        .dualXp,
    ).toBeUndefined()
  })

  it('writes dual_xp when the character has a dual XP state', () => {
    const row = convertToSupabase({ ...character, dualXp: persisted })

    expect(row.dual_xp).toEqual(persisted)
  })

  it('omits dual_xp when undefined (never nulls server data)', () => {
    const row = convertToSupabase(character)

    expect(row).not.toHaveProperty('dual_xp')
  })

  it('round-trips the dual XP state through both converters', () => {
    const char = convertFromSupabase({ ...baseRow, dual_xp: persisted })

    expect(convertToSupabase(char).dual_xp).toEqual(persisted)
  })

  it('detects a missing dual_xp column error', () => {
    expect(
      isMissingDualXpColumn({
        code: 'PGRST204',
        message: "Could not find the 'dual_xp' column of 'characters' in the schema cache",
      }),
    ).toBe(true)
    expect(
      isMissingDualXpColumn({ code: '42703', message: 'column characters.dual_xp does not exist' }),
    ).toBe(true)
    expect(
      isMissingDualXpColumn({ code: 'PGRST204', message: "Could not find the 'companion' column" }),
    ).toBe(false)
    expect(isMissingDualXpColumn(null)).toBe(false)
  })

  it('omitDualXp strips the column before retrying a write', () => {
    expect(omitDualXp({ name: 'Hero', dual_xp: persisted })).toEqual({ name: 'Hero' })
  })
})
