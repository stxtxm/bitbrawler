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

describe('Dual XP monitoring dans l’analyse QA (#1935, #2005)', () => {
  it('ne déclare pas le cap franchi quand seul l’offline gonfle l’XP non attribuée', () => {
    const report = analyze(runsWithXp(6, 100), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.runs_with_data).toBe(6)
    expect(report.dual_xp.active_xp).toBe(500)
    expect(report.dual_xp.passive_xp).toBe(0)
    expect(report.dual_xp.passive_to_active_ratio).toBe(0)
    expect(report.dual_xp.passive_share_pct).toBe(0)
    expect(report.dual_xp.ratio_breached).toBe(false)
    expect(report.dual_xp.classification).toBe('active-dominant')
    expect(report.dual_xp.lifetime_passive_xp).toBe(4500)
    expect(report.dual_xp.lifetime_idle_share_pct).toBe(90)
  })

  it('classe en no-signal quand seule l’XP passive observée est capturée', () => {
    const report = analyze(runsWithXp(6, null, 100), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.active_xp).toBe(0)
    expect(report.dual_xp.passive_xp).toBe(500)
    expect(report.dual_xp.passive_to_active_ratio).toBeNull()
    expect(report.dual_xp.ratio_breached).toBe(false)
    expect(report.dual_xp.classification).toBe('no-signal')
  })

  it('ne cite aucune issue fermée dans les suggestions', () => {
    const runs = runsWithXp(6, null, 100)

    const suggestions = analyze(runs, '2026-12-14T12:00:00.000Z').suggestions
    expect(suggestions.some(s => s.includes('#1377'))).toBe(false)
    expect(suggestions.some(s => s.includes('#1920'))).toBe(false)
    expect(dualXpSuggestions(runs)).toEqual([])
  })

  it('classe en balanced quand le ratio observé reste sous le plafond', () => {
    const report = analyze(runsWithXp(6, 400, 600), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.passive_to_active_ratio).toBe(1.5)
    expect(report.dual_xp.ratio_breached).toBe(false)
    expect(report.dual_xp.classification).toBe('balanced')
    expect(dualXpSuggestions(runsWithXp(6, 400, 600))).toEqual([])
  })

  it('classe en active-dominant quand l’XP active domine', () => {
    const report = analyze(runsWithXp(6, 900), '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.passive_to_active_ratio).toBe(0)
    expect(report.dual_xp.classification).toBe('active-dominant')
  })

  it('émet une seule suggestion quand le ratio observé dépasse le plafond configuré', () => {
    const suggestions = dualXpSuggestions(runsWithXp(6, 100, 300))

    expect(suggestions).toHaveLength(1)
    expect(suggestions[0]).toContain('Dual XP ratio passive/active 3')
    expect(suggestions[0]).toContain(`> ${DUAL_XP_CONFIG.MAX_PASSIVE_RATIO}`)
    expect(suggestions[0]).toContain('75.0 % observed passive on 6 runs')
    expect(suggestions[0]).not.toContain('#1920')
  })

  it('suggère une hausse graduelle du multiplicateur passif en fenêtre récente active-dominant', () => {
    const suggestions = dualXpSuggestions(runsWithXp(6, 900))

    expect(suggestions).toHaveLength(1)
    expect(suggestions[0]).toContain('Dual XP ratio passive/active 0')
    expect(suggestions[0]).toContain(`< ${1 / DUAL_XP_CONFIG.MAX_PASSIVE_RATIO}`)
    expect(suggestions[0]).toContain('PASSIVE_XP_MULTIPLIER')
    expect(suggestions[0]).toContain('0.05')
    expect(suggestions[0]).toContain('0.4')
    expect(suggestions[0]).not.toContain('#1920')
  })

  it('ne suggère aucun ajustement au ratio équilibré observé en QA (#1929)', () => {
    const suggestions = dualXpSuggestions(runsWithXp(6, 400, 536))

    expect(suggestions).toEqual([])
  })

  it('ne suggère rien avec moins de runs que le seuil minimal', () => {
    expect(dualXpSuggestions(runsWithXp(4, 100))).toEqual([])
    expect(dualXpSuggestions(runsWithXp(4, 900))).toEqual([])
  })

  it('valide le bilan QA #1929 au ratio observé 1.34 sans suggestion de rééquilibrage', () => {
    const runs = runsWithXp(30, 400, 536)
    const report = analyze(runs, '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.active_xp).toBe(11600)
    expect(report.dual_xp.passive_xp).toBe(15544)
    expect(report.dual_xp.passive_to_active_ratio).toBe(1.34)
    expect(report.dual_xp.classification).toBe('balanced')
    expect(report.dual_xp.ratio_breached).toBe(false)
    expect(dualXpSuggestions(runs)).toEqual([])
  })

  it('lit la fenêtre récente et jamais le cumul historique', () => {
    const oldBreached = runsWithXp(6, 100, 300)
    const recentNoSignal = Array.from({ length: 30 }, (_, index) =>
      makeRun({ index: index + 6, totalXp: 7000 + index * 1000, fightXp: null, idleXp: 100 }),
    )
    const runs = [...oldBreached, ...recentNoSignal]
    const report = analyze(runs, '2026-12-14T12:00:00.000Z')

    expect(report.dual_xp.ratio_breached).toBe(true)
    expect(report.dual_xp.lifetime_idle_share_pct).toBeGreaterThan(0)
    expect(dualXpSuggestions(runs)).toEqual([])
  })
})
