import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveOpsHud, getBiomeVariantPalette, formatBurstCountdown, getMonsterPaletteForBiome } from '../../components/arena/LiveOpsHud'
import { MONSTER_PALETTES } from '../../data/monsterAssets'

describe('LiveOpsHud', () => {
  it('is hidden when no surge and no burst', () => {
    const { container } = render(<LiveOpsHud activeSurge={null} burstActive={false} burstEndsAt={null} surgeModifier={1.25} />)
    expect(container.firstChild).toBeNull()
    expect(screen.queryByTestId('liveops-hud')).toBeNull()
  })

  it('shows compact surge badge when activeSurge set', () => {
    render(<LiveOpsHud activeSurge="volcanic" burstActive={false} burstEndsAt={null} surgeModifier={1.25} />)
    expect(screen.getByTestId('liveops-hud')).toBeInTheDocument()
    const badge = screen.getByTestId('liveops-surge-badge')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('title', 'Biome Surge: Volcanic — +25% essence & XP')
    expect(screen.getByText('Volcanic')).toBeInTheDocument()
    expect(screen.getByText('+25%')).toBeInTheDocument()
    expect(screen.queryByText(/Biome Surge:/)).toBeNull()
  })

  it('shows surge badge for plains with +25% label', () => {
    render(<LiveOpsHud activeSurge="plains" burstActive={false} burstEndsAt={null} surgeModifier={1.25} />)
    expect(screen.getByText(/Plains/)).toBeInTheDocument()
    expect(screen.getByText(/\+25%/)).toBeInTheDocument()
  })

  it('shows burst countdown when active', () => {
    const now = Date.now()
    const endsAt = now + 3600 * 1000 + 5000
    render(<LiveOpsHud activeSurge={null} burstActive burstEndsAt={endsAt} surgeModifier={1.25} />)
    expect(screen.getByTestId('liveops-burst-countdown')).toBeInTheDocument()
    expect(screen.getByText(/BURST/)).toBeInTheDocument()
  })

  it('shows both surge and burst when both active', () => {
    const now = Date.now()
    const endsAt = now + 7200 * 1000
    render(<LiveOpsHud activeSurge="abyssal" burstActive burstEndsAt={endsAt} surgeModifier={1.25} />)
    expect(screen.getByTestId('liveops-surge-badge')).toBeInTheDocument()
    expect(screen.getByTestId('liveops-burst-countdown')).toBeInTheDocument()
    expect(screen.getByText(/Frostpeak/)).toBeInTheDocument()
  })

  it('hides burst when burstActive false even if endsAt set', () => {
    const endsAt = Date.now() + 10000
    render(<LiveOpsHud activeSurge={null} burstActive={false} burstEndsAt={endsAt} surgeModifier={1.25} />)
    expect(screen.queryByTestId('liveops-burst-countdown')).toBeNull()
    expect(screen.queryByTestId('liveops-hud')).toBeNull()
  })

  it('reuses 8-bit wood styling via shop-panel class', () => {
    render(<LiveOpsHud activeSurge="volcanic" burstActive={false} burstEndsAt={null} surgeModifier={1.25} />)
    expect(screen.getByTestId('liveops-hud').className).toContain('shop-panel')
  })

  it('applies surgeModifier percent correctly', () => {
    render(<LiveOpsHud activeSurge="volcanic" burstActive={false} burstEndsAt={null} surgeModifier={1.5} />)
    expect(screen.getByText(/\+50%/)).toBeInTheDocument()
  })
})

describe('LiveOpsHud weekend surge', () => {
  const FIXED_NOW = Date.UTC(2026, 9, 3, 12, 0, 0)

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders the event label and countdown when active', () => {
    const endsAt = FIXED_NOW + (2 * 3600 + 5 * 60 + 9) * 1000
    render(<LiveOpsHud activeSurge={null} burstActive={false} burstEndsAt={null} surgeModifier={1.25} weekendSurge={{ label: 'Goblin Rush', endsAt }} />)
    const badge = screen.getByTestId('liveops-weekend-surge')
    expect(badge).toBeInTheDocument()
    expect(screen.getByText(/Goblin Rush/)).toBeInTheDocument()
    expect(screen.getByText(/02:05:09/)).toBeInTheDocument()
  })

  it('is hidden when no weekend surge is passed', () => {
    const { container } = render(<LiveOpsHud activeSurge={null} burstActive={false} burstEndsAt={null} surgeModifier={1.25} />)
    expect(container.firstChild).toBeNull()
    expect(screen.queryByTestId('liveops-weekend-surge')).toBeNull()
  })

  it('is hidden when the event already ended and never shows a negative counter', () => {
    const { container } = render(<LiveOpsHud activeSurge={null} burstActive={false} burstEndsAt={null} surgeModifier={1.25} weekendSurge={{ label: 'Goblin Rush', endsAt: FIXED_NOW - 1000 }} />)
    expect(container.firstChild).toBeNull()
    expect(screen.queryByTestId('liveops-weekend-surge')).toBeNull()
    expect(screen.queryByText(/-\d/)).toBeNull()
  })

  it('counts down every second and disappears at expiry', () => {
    const endsAt = FIXED_NOW + 2000
    render(<LiveOpsHud activeSurge={null} burstActive={false} burstEndsAt={null} surgeModifier={1.25} weekendSurge={{ label: 'Goblin Rush', endsAt }} />)
    expect(screen.getByText(/00:00:02/)).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText(/00:00:01/)).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.queryByTestId('liveops-weekend-surge')).toBeNull()
  })

  it('keeps status accessibility semantics and a descriptive label', () => {
    const endsAt = FIXED_NOW + (2 * 3600 + 5 * 60 + 9) * 1000
    render(<LiveOpsHud activeSurge={null} burstActive={false} burstEndsAt={null} surgeModifier={1.25} weekendSurge={{ label: 'Goblin Rush', endsAt }} />)
    const hud = screen.getByTestId('liveops-hud')
    expect(hud).toHaveAttribute('role', 'status')
    expect(hud).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByTestId('liveops-weekend-surge')).toHaveAttribute('aria-label', 'Weekend Surge Goblin Rush, fin dans 02:05:09')
  })

  it('keeps biome surge and burst badges alongside the weekend banner', () => {
    const endsAt = FIXED_NOW + 3600 * 1000
    render(<LiveOpsHud activeSurge="volcanic" burstActive burstEndsAt={endsAt} surgeModifier={1.25} weekendSurge={{ label: 'Goblin Rush', endsAt }} />)
    expect(screen.getByTestId('liveops-surge-badge')).toBeInTheDocument()
    expect(screen.getByTestId('liveops-burst-countdown')).toBeInTheDocument()
    expect(screen.getByTestId('liveops-weekend-surge')).toBeInTheDocument()
  })
})

describe('palette swaps', () => {
  it('returns distinct palette for volcanic vs plains', () => {
    const plains = getBiomeVariantPalette('goblin', 'plains')
    const volcanic = getBiomeVariantPalette('goblin', 'volcanic')
    expect(plains).not.toEqual(volcanic)
    expect(plains[1]).not.toBe(volcanic[1])
  })

  it('keeps transparent entries untouched', () => {
    const volcanic = getBiomeVariantPalette('goblin', 'volcanic')
    expect(volcanic[0]).toBe('transparent')
  })

  it('provides alias getMonsterPaletteForBiome', () => {
    const a = getBiomeVariantPalette('magma_golem', 'abyssal')
    const b = getMonsterPaletteForBiome('magma_golem', 'abyssal')
    expect(a).toEqual(b)
  })

  it('forest and desert produce variant palettes without new assets', () => {
    const base = MONSTER_PALETTES['goblin']
    const forest = getBiomeVariantPalette('goblin', 'plains' as any)
    const desert = getBiomeVariantPalette('goblin', 'volcanic' as any)
    expect(Object.keys(forest).length).toBe(Object.keys(base).length)
    expect(Object.keys(desert).length).toBe(Object.keys(base).length)
  })
})

describe('formatBurstCountdown', () => {
  it('formats hh:mm:ss when less than a day', () => {
    const now = Date.UTC(2026, 0, 2, 12, 0, 0)
    const ends = now + (2 * 3600 + 5 * 60 + 9) * 1000
    expect(formatBurstCountdown(ends, now)).toBe('02:05:09')
  })

  it('formats with days when >=24h', () => {
    const now = Date.UTC(2026, 0, 2, 12, 0, 0)
    const ends = now + (26 * 3600 + 1 * 60) * 1000
    expect(formatBurstCountdown(ends, now)).toBe('1j 02:01:00')
  })

  it('clamps to 00:00:00 when expired', () => {
    const now = Date.UTC(2026, 0, 2, 12, 0, 0)
    const ends = now - 1000
    expect(formatBurstCountdown(ends, now)).toBe('00:00:00')
  })
})
