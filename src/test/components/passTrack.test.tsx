import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { PassTrack } from '../../components/pass/PassTrack'
import { SEASONAL_PASS_TIERS } from '../../data/seasonalPass'

vi.mock('../../components/pass/SeasonLeaderboard', () => ({
  SeasonLeaderboard: ({ seasonId }: { seasonId: string }) => (
    <div data-testid="season-leaderboard" data-season={seasonId} />
  ),
}))

const baseProps = {
  seasonId: '2026-S09',
  passXp: 0,
  currentTier: 0,
  progressPct: 0,
  claimed: [] as number[],
  tiers: SEASONAL_PASS_TIERS,
  maxXp: SEASONAL_PASS_TIERS[SEASONAL_PASS_TIERS.length - 1].xpRequired,
  xpToNext: SEASONAL_PASS_TIERS[0].xpRequired,
  onClaim: vi.fn(),
  onClose: vi.fn(),
}

describe('PassTrack', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders mastery pass title', () => {
    render(<PassTrack {...baseProps} />)
    expect(screen.getByText(/MASTERY PASS/)).toBeTruthy()
  })

  it('renders season label with tier count', () => {
    render(<PassTrack {...baseProps} seasonId="2026-S09" />)
    expect(screen.getByText(/2026-S09/)).toBeTruthy()
    expect(screen.getByText(/30 paliers/)).toBeTruthy()
  })

  it('renders 30 tier cards', () => {
    render(<PassTrack {...baseProps} />)
    for (let i = 1; i <= 30; i++) {
      expect(screen.getByTestId(`pass-tier-${i}`)).toBeTruthy()
    }
  })

  it('shows progress bar with correct percentage', () => {
    render(<PassTrack {...baseProps} progressPct={42} />)
    const bar = screen.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('42')
  })

  it('displays tier level and xpRequired for each tier', () => {
    render(<PassTrack {...baseProps} />)
    expect(screen.getByText('LVL 1')).toBeTruthy()
    expect(screen.getByText('LVL 30')).toBeTruthy()
    expect(screen.getByText(`${SEASONAL_PASS_TIERS[0].xpRequired} XP`)).toBeTruthy()
  })

  it('shows LOCKED buttons when no xp', () => {
    render(<PassTrack {...baseProps} passXp={0} />)
    const lockBtns = screen.getAllByText('LOCKED')
    expect(lockBtns.length).toBe(30)
  })

  it('shows CLAIM button for unlocked unclaimed tier', () => {
    const xp = SEASONAL_PASS_TIERS[0].xpRequired
    render(<PassTrack {...baseProps} passXp={xp} currentTier={1} />)
    const claimBtns = screen.getAllByText('CLAIM')
    expect(claimBtns.length).toBeGreaterThanOrEqual(1)
    expect(claimBtns[0]).not.toBeDisabled()
  })

  it('shows CLAIMED for already claimed tier', () => {
    const xp = SEASONAL_PASS_TIERS[0].xpRequired
    render(<PassTrack {...baseProps} passXp={xp} currentTier={1} claimed={[1]} />)
    expect(screen.getByText('CLAIMED')).toBeTruthy()
  })

  it('calls onClaim when clicking CLAIM', () => {
    const onClaim = vi.fn()
    const xp = SEASONAL_PASS_TIERS[2].xpRequired
    render(<PassTrack {...baseProps} passXp={xp} currentTier={3} onClaim={onClaim} />)
    const claimBtns = screen.getAllByRole('button', { name: /claim tier/i })
    const unlocked = claimBtns.find(b => !b.hasAttribute('disabled'))
    expect(unlocked).toBeTruthy()
    fireEvent.click(unlocked!)
    expect(onClaim).toHaveBeenCalled()
  })

  it('disables CLAIM for locked tiers', () => {
    render(<PassTrack {...baseProps} passXp={0} />)
    const btns = screen.getAllByRole('button', { name: /claim tier/i })
    btns.forEach(b => expect(b).toBeDisabled())
  })

  it('shows reward type for each tier', () => {
    render(<PassTrack {...baseProps} />)
    const hasEssence = screen.getAllByText('essence').length > 0
    const hasReroll = screen.getAllByText('reroll').length > 0
    const hasPity = screen.getAllByText('pity').length > 0
    const hasBiome = screen.getAllByText('biome_token').length > 0
    expect(hasEssence).toBe(true)
    expect(hasReroll).toBe(true)
    expect(hasPity).toBe(true)
    expect(hasBiome).toBe(true)
  })

  it('shows current tier and xp in header', () => {
    render(<PassTrack {...baseProps} passXp={500} currentTier={3} />)
    expect(screen.getByText(/Tier 3 \/ 30/)).toBeTruthy()
    expect(screen.getByText(/500 \/ 900 XP/)).toBeTruthy()
  })

  it('shows xpToNext when not max', () => {
    render(<PassTrack {...baseProps} passXp={0} xpToNext={100} />)
    expect(screen.getByText(/100 XP → prochain palier/)).toBeTruthy()
  })

  it('shows MAX when at max xp', () => {
    render(<PassTrack {...baseProps} passXp={900} xpToNext={0} progressPct={100} />)
    expect(screen.getByText('MAX')).toBeTruthy()
  })

  it('renders close button and calls onClose', () => {
    const onClose = vi.fn()
    render(<PassTrack {...baseProps} onClose={onClose} />)
    const closeBtn = screen.getByRole('button', { name: /close pass/i })
    fireEvent.click(closeBtn)
    expect(onClose).toHaveBeenCalled()
  })

  it('uses .pass-* classes', () => {
    const { container } = render(<PassTrack {...baseProps} />)
    expect(container.querySelector('.pass-panel')).toBeTruthy()
    expect(container.querySelector('.pass-track')).toBeTruthy()
    expect(container.querySelector('.pass-progress-bar')).toBeTruthy()
    expect(container.querySelector('.pass-tier-card')).toBeTruthy()
  })

  it('monte le leaderboard saisonnier avec la saison courante', () => {
    render(<PassTrack {...baseProps} seasonId="2026-12" />)
    expect(screen.getByTestId('season-leaderboard')).toHaveAttribute('data-season', '2026-12')
  })

  it('renders cosmetic tier labels', () => {
    const cosmeticTiers = [{ level: 1, xpRequired: 100, reward: { type: 'skin', amount: 1 } }]
    render(<PassTrack {...baseProps} tiers={cosmeticTiers} />)
    expect(screen.getByText('Skin')).toBeTruthy()
  })
})

describe('PassTrack premium track', () => {
  const premiumRewards = [
    { tier: 3, type: 'palette', label: 'Palette Neon-01' },
    { tier: 6, type: 'frame', label: 'Cadre Dojo' },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the premium badge locked by default', () => {
    render(<PassTrack {...baseProps} />)
    const badge = screen.getByTestId('pass-premium-badge')
    expect(badge.textContent).toBe('PREMIUM')
    expect(badge.className).toContain('pass-premium-locked')
  })

  it('shows the premium badge as active when unlocked', () => {
    render(<PassTrack {...baseProps} premium />)
    const badge = screen.getByTestId('pass-premium-badge')
    expect(badge.textContent).toBe('PREMIUM ACTIF')
    expect(badge.className).toContain('pass-premium-active')
  })

  it('renders cosmetic premium rewards locked without premium', () => {
    render(
      <PassTrack
        {...baseProps}
        passXp={SEASONAL_PASS_TIERS[5].xpRequired}
        premiumRewards={premiumRewards}
      />,
    )
    expect(screen.getByTestId('pass-premium-tier-3')).toBeTruthy()
    expect(screen.getByText('Palette Neon-01')).toBeTruthy()
    expect(screen.getByText('PREMIUM VERROUILLE')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Claim premium tier 3' })).toBeDisabled()
  })

  it('claims an unlocked premium cosmetic', () => {
    const onClaimPremium = vi.fn()
    render(
      <PassTrack
        {...baseProps}
        passXp={SEASONAL_PASS_TIERS[5].xpRequired}
        premium
        premiumRewards={premiumRewards}
        onClaimPremium={onClaimPremium}
      />,
    )
    const btn = screen.getByRole('button', { name: 'Claim premium tier 3' })
    expect(btn).not.toBeDisabled()
    fireEvent.click(btn)
    expect(onClaimPremium).toHaveBeenCalledWith(3)
  })

  it('shows CLAIMED for an already claimed premium reward', () => {
    render(
      <PassTrack
        {...baseProps}
        premium
        premiumClaimed={[3]}
        premiumRewards={premiumRewards}
        onClaimPremium={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Premium tier 3 claimed' })).toBeDisabled()
  })

  it('never renders stat bonuses in the premium track', () => {
    render(
      <PassTrack
        {...baseProps}
        premium
        premiumRewards={[{ tier: 3, type: 'strength', label: '+5 Force' }]}
        onClaimPremium={vi.fn()}
      />,
    )
    expect(screen.queryByText('+5 Force')).toBeNull()
    expect(screen.queryByTestId('pass-premium-tier-3')).toBeNull()
  })

  it('keeps premium claim disabled below the tier threshold', () => {
    render(
      <PassTrack
        {...baseProps}
        passXp={0}
        premium
        premiumRewards={premiumRewards}
        onClaimPremium={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Claim premium tier 3' })).toBeDisabled()
  })
})

describe('PassTrack missions', () => {
  const missions = [
    { id: 'fight', label: 'Gagner 3 combats', progress: 1, target: 3, xp: 40 },
    { id: 'salvage', label: 'Salvager 2 objets', progress: 2, target: 2, xp: 25 },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders mission progress', () => {
    render(<PassTrack {...baseProps} missions={missions} />)
    expect(screen.getByTestId('pass-mission-fight')).toBeTruthy()
    expect(screen.getByText('Gagner 3 combats')).toBeTruthy()
    expect(screen.getByText('1 / 3')).toBeTruthy()
    expect(screen.getByText('+40 XP')).toBeTruthy()
    const bar = screen.getByRole('progressbar', { name: 'Progression Gagner 3 combats' })
    expect(bar.getAttribute('aria-valuenow')).toBe('33')
  })

  it('marks a completed mission', () => {
    render(<PassTrack {...baseProps} missions={missions} />)
    expect(screen.getByTestId('pass-mission-salvage').className).toContain('pass-mission-complete')
  })

  it('hides the mission section without missions', () => {
    render(<PassTrack {...baseProps} />)
    expect(screen.queryByText('MISSIONS DE SAISON')).toBeNull()
  })
})

describe('PassTrack season reset', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('asks for confirmation before resetting the season', () => {
    const onResetSeason = vi.fn()
    render(<PassTrack {...baseProps} onResetSeason={onResetSeason} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reset season' }))
    expect(onResetSeason).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reset season' }))
    expect(onResetSeason).toHaveBeenCalledTimes(1)
  })

  it('cancels the season reset', () => {
    const onResetSeason = vi.fn()
    render(<PassTrack {...baseProps} onResetSeason={onResetSeason} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reset season' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel reset season' }))
    expect(onResetSeason).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Reset season' })).toBeTruthy()
  })

  it('hides the reset without a handler', () => {
    render(<PassTrack {...baseProps} />)
    expect(screen.queryByRole('button', { name: 'Reset season' })).toBeNull()
  })
})
