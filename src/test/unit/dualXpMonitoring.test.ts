import { describe, it, expect } from 'vitest'
import { analyze, type RunRecord } from '../../../scripts/analyze-qa-stats'
import { DUAL_XP_CONFIG } from '../../config/dualXPConfig'

function makeRun(options: {
  index: number
  totalXp: number
  fightXp: number | null
  idleXp?: number
}): RunRecord {
  return {
    date: '2026-12-14T10:00:00.000Z',
    run: `run-${options.index}`,
    character: 'QA-DUAL',
    initial_level: 10,
    final_stats: { level: 10, xp: 0, wins: 0, losses: 0 },
    fights: [{ result: 'victory', xp: options.fightXp, fight_duration_ms: 4000 }],
    idle_fights: options.idleXp
      ? [{ result: 'victory', xp: options.idleXp, essence: 0, monster: 'GOBLIN' }]
      : [],
    progression_curve: { level: 10, total_xp: options.totalXp, xp_for_next: 1000, percent: 10 },
    errors: [],
  }
}

function runsWithXp(count: number, fightXp: number | null, idleXp = 0): RunRecord[] {
  return Array.from({ length: count }, (_, index) =>
    makeRun({ index, totalXp: (index + 1) * 1000, fightXp, idleXp }),
  )
}

function dualXpSuggestions(runs: RunRecord[]): string[] {
  return analyze(runs, '2026-12-14T12:00:00.000Z').suggestions.filter(s => s.includes('Dual XP ratio'))
}

describe('Dual XP monitoring dans l’analyse QA (#1935)', () => {
  it('expose un bloc dual_xp cohérent avec la comptabilité XP', () => {
    const report = analyze(runsWithXp(6, 100), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.runs_with_data).toBe(6)
    expect(report.dual_xp.active_xp).toBe(500)
    expect(report.dual_xp.passive_xp).toBe(4500)
    expect(report.dual_xp.passive_to_active_ratio).toBe(9)
    expect(report.dual_xp.passive_share_pct).toBe(90)
    expect(report.dual_xp.ratio_breached).toBe(true)
    expect(report.dual_xp.classification).toBe('passive-dominant')
  })

  it('classe en no-signal quand seule l’XP passive est capturée', () => {
    const report = analyze(runsWithXp(6, null, 100), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.active_xp).toBe(0)
    expect(report.dual_xp.passive_xp).toBeGreaterThan(0)
    expect(report.dual_xp.passive_to_active_ratio).toBeNull()
    expect(report.dual_xp.ratio_breached).toBe(false)
    expect(report.dual_xp.classification).toBe('no-signal')
  })

  it('ne suggère pas de rééquilibrage sans XP active capturée', () => {
    const runs = runsWithXp(6, null, 100)

    expect(analyze(runs, '2026-12-14T12:00:00.000Z').suggestions.some(s => s.includes('#1377'))).toBe(true)
    expect(dualXpSuggestions(runs)).toEqual([])
  })

  it('classe en balanced quand le ratio reste sous le plafond', () => {
    const report = analyze(runsWithXp(6, 400), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.passive_to_active_ratio).toBe(1.5)
    expect(report.dual_xp.classification).toBe('balanced')
    expect(dualXpSuggestions(runsWithXp(6, 400))).toEqual([])
  })

  it('classe en active-dominant quand l’XP active domine', () => {
    const report = analyze(runsWithXp(6, 900), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.passive_to_active_ratio).toBeCloseTo(0.11, 2)
    expect(report.dual_xp.classification).toBe('active-dominant')
  })

  it('émet une seule suggestion quand le ratio dépasse le plafond configuré', () => {
    const suggestions = dualXpSuggestions(runsWithXp(6, 100))

    expect(suggestions).toHaveLength(1)
    expect(suggestions[0]).toContain('Dual XP ratio passive/active 9')
    expect(suggestions[0]).toContain(`> ${DUAL_XP_CONFIG.MAX_PASSIVE_RATIO}`)
    expect(suggestions[0]).toContain('90.0 % passive on 6 runs')
  })

  it('ne suggère rien avec moins de runs que le seuil minimal', () => {
    expect(dualXpSuggestions(runsWithXp(4, 100))).toEqual([])
  })

  it('lit la fenêtre récente et jamais le cumul historique', () => {
    const oldBalanced = runsWithXp(6, 900)
    const recentNoSignal = Array.from({ length: 30 }, (_, index) =>
      makeRun({ index: index + 6, totalXp: 7000 + index * 1000, fightXp: null, idleXp: 100 }),
    )
    const runs = [...oldBalanced, ...recentNoSignal]
    const report = analyze(runs, '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.active_xp).toBeGreaterThan(0)
    expect(report.dual_xp.passive_xp).toBeGreaterThan(report.dual_xp.active_xp)
    expect(dualXpSuggestions(runs)).toEqual([])
  })
})
