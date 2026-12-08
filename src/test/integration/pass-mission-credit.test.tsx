import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { computeMissionXp, resolveSeasonMissions } from '../../data/passMissions'
import { getMonthlySeasonId } from '../../data/seasonalPass'
import { useArenaCombat } from '../../hooks/useArenaCombat'
import { usePassProgress } from '../../hooks/usePassProgress'
import type { Character } from '../../types/Character'
import type { MatchmakingResult } from '../../utils/matchmakingUtils'
import { clearMissionEvents, getSeasonId, readMissionEvents } from '../../utils/passMissionEvents'
import {
  clearMissionRewards,
  readMissionRewards,
  recordMissionProgress,
} from '../../utils/passMissionRewards'
import { clearPassProgress, loadPassProgress } from '../../utils/passStorage'

const CHARACTER_ID = 'e2e-pass-char'

const gameMocks = vi.hoisted(() => ({
  addEssence: vi.fn(),
  setCharacter: vi.fn(),
}))

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(() => ({
    activeCharacter: { id: CHARACTER_ID, seed: 'e2e-pass-seed' },
    addEssence: gameMocks.addEssence,
    setCharacter: gameMocks.setCharacter,
  })),
}))

const missionSource = {
  getMissionsForSeason: resolveSeasonMissions,
  computeMissionXp: (kind: string, count: number) => computeMissionXp(kind as Parameters<typeof computeMissionXp>[0], count),
}

function expectedMissionXp(passSeasonId: string): number {
  return resolveSeasonMissions(passSeasonId)
    .reduce((sum, mission) => sum + computeMissionXp(mission.kind, mission.target), 0)
}

function instrumentAllMissions(missionSeasonId: string): void {
  for (const mission of resolveSeasonMissions(getMonthlySeasonId())) {
    for (let i = 0; i < mission.target; i++) {
      recordMissionProgress(mission.kind, missionSeasonId, CHARACTER_ID)
    }
  }
}

describe('pass missions — crédit de bout en bout', () => {
  beforeEach(() => {
    localStorage.clear()
    clearMissionEvents()
    clearMissionRewards()
    clearPassProgress()
    gameMocks.addEssence.mockReset()
    gameMocks.setCharacter.mockReset()
  })

  it('crédite les quatre événements de jeu dans la vue du pass une seule fois', async () => {
    const missionSeasonId = getSeasonId()
    const passSeasonId = getMonthlySeasonId()
    const total = expectedMissionXp(passSeasonId)

    instrumentAllMissions(missionSeasonId)

    expect(readMissionEvents(missionSeasonId, CHARACTER_ID).map(event => event.kind)).toEqual(
      expect.arrayContaining(['fight', 'salvage', 'idle_claim', 'streak']),
    )
    expect(loadPassProgress(passSeasonId, CHARACTER_ID).xp).toBe(total)
    expect(readMissionRewards(missionSeasonId, CHARACTER_ID)).toHaveLength(
      resolveSeasonMissions(passSeasonId).length,
    )

    const { result } = renderHook(() =>
      usePassProgress({ seasonId: passSeasonId, missions: missionSource }),
    )
    await waitFor(() => expect(result.current.passXp).toBe(total))
    expect(result.current.missions.every(mission => mission.complete)).toBe(true)

    for (const kind of ['fight', 'salvage', 'idle_claim', 'streak'] as const) {
      recordMissionProgress(kind, missionSeasonId, CHARACTER_ID)
    }
    await waitFor(() => expect(result.current.passXp).toBe(total))

    const remounted = renderHook(() =>
      usePassProgress({ seasonId: passSeasonId, missions: missionSource }),
    )
    await waitFor(() => expect(remounted.result.current.passXp).toBe(total))
    expect(loadPassProgress(passSeasonId, CHARACTER_ID).xp).toBe(total)
  })

  it('crédite la mission fight depuis les victoires réelles de l arène', async () => {
    const missionSeasonId = getSeasonId()
    const passSeasonId = getMonthlySeasonId()
    const fightMissions = resolveSeasonMissions(passSeasonId).filter(mission => mission.kind === 'fight')
    const fightTarget = Math.min(...fightMissions.map(mission => mission.target))
    const expectedFightXp = fightMissions
      .filter(mission => mission.target <= fightTarget)
      .reduce((sum, mission) => sum + computeMissionXp(mission.kind, mission.target), 0)
    const character: Character = {
      id: CHARACTER_ID,
      seed: 'e2e-pass-seed',
      name: 'Hero',
      gender: 'male',
      level: 10,
      experience: 0,
      strength: 10,
      vitality: 10,
      dexterity: 10,
      luck: 10,
      intelligence: 10,
      focus: 10,
      hp: 100,
      maxHp: 100,
      wins: 0,
      losses: 0,
      fightsLeft: 5,
      pveFightsLeft: 30,
      lastFightReset: 0,
      inventory: [],
      equippedItems: { weapon: null, armor: null, accessory: null },
    }
    const opponent: Character = { ...character, id: 'opponent', seed: 'opponent-seed', name: 'Brute' }
    const match: MatchmakingResult = { opponent, matchType: 'pve', candidates: [] }
    const arena = renderHook(() => useArenaCombat({
      character,
      isOfflineMode: false,
      connectionMessage: 'offline',
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      startMatchmaking: vi.fn().mockResolvedValue(match),
      findPreviewOpponent: vi.fn().mockResolvedValue(match),
      useFight: vi.fn().mockResolvedValue(null),
      useBossFight: vi.fn().mockResolvedValue(null),
      onLevelUp: vi.fn(),
      salvageItems: vi.fn().mockResolvedValue(null),
    }))

    for (let i = 0; i < fightTarget; i++) {
      await act(async () => {
        await arena.result.current.onFight()
      })
      await act(async () => {
        await arena.result.current.onCombatComplete(true, 40)
      })
    }

    expect(readMissionEvents(missionSeasonId, CHARACTER_ID)).toHaveLength(fightTarget)
    expect(loadPassProgress(passSeasonId, CHARACTER_ID).xp).toBe(expectedFightXp)
    const { result } = renderHook(() =>
      usePassProgress({ seasonId: passSeasonId, missions: missionSource }),
    )
    await waitFor(() => expect(result.current.passXp).toBe(expectedFightXp))
  })

  it('isole le crédit par personnage', async () => {
    const missionSeasonId = getSeasonId()
    const passSeasonId = getMonthlySeasonId()

    instrumentAllMissions(missionSeasonId)

    expect(loadPassProgress(passSeasonId, 'another-char').xp).toBe(0)
    const { result } = renderHook(() =>
      usePassProgress({ seasonId: passSeasonId, missions: missionSource }),
    )
    await waitFor(() => expect(result.current.passXp).toBe(expectedMissionXp(passSeasonId)))
    expect(readMissionEvents(missionSeasonId, 'another-char')).toEqual([])
  })

  it('câble les quatre points d instrumentation sur recordMissionProgress', () => {
    const read = (file: string) => readFileSync(resolve(process.cwd(), file), 'utf8')
    const files = {
      fight: read('src/hooks/useArenaCombat.ts'),
      salvage: read('src/context/GameContext.tsx'),
      streak: read('src/context/GameContext.tsx'),
      idle_claim: read('src/hooks/useIdleCombat.ts'),
    }

    for (const [kind, source] of Object.entries(files)) {
      expect(source).toMatch(new RegExp(`recordMissionProgress\\('${kind}'`))
      expect(source).not.toMatch(/recordMissionEvent\(/)
    }
  })
})
