import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useState, type ComponentProps } from 'react'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { IdleRunnerScene } from '../../components/IdleRunnerScene'
import type { ReturnRitualGains } from '../../utils/returnRitualUtils'
import { SPRITE_ATTACK_IMPACT_MS } from '../../components/sprite/SpriteCanvas'
import { ParticleSystem } from '../../utils/particleSystem'
import { clearCosmetics, equipCosmetic, grantCosmetic } from '../../utils/cosmeticStorage'

const sound = vi.hoisted(() => ({ playSound: vi.fn() }))
vi.mock('../../hooks/useSound', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../hooks/useSound')>()
  return { ...actual, playSound: sound.playSound }
})

// Mock PixelCharacter — renders a simple div with provided props
vi.mock('../../components/PixelCharacter', () => ({
  PixelCharacter: ({ seed }: { seed: string }) => (
    <div data-testid="pixel-character" data-seed={seed}>CHAR</div>
  ),
}))

// Mock PixelMonster — renders a simple div
vi.mock('../../components/PixelMonster', () => ({
  PixelMonster: ({ monsterId }: { monsterId: string }) => (
    <div data-testid="pixel-monster" data-monster={monsterId}>MONSTER</div>
  ),
}))

// Mock ParticleSystem
vi.mock('../../utils/particleSystem', () => ({
  ParticleSystem: class {
    mount() { /* noop */ }
    destroy() { /* noop */ }
    emit() { /* noop */ }
  },
}))

// Mock useLowPerformanceMode
const perf = vi.hoisted(() => ({ low: false }))
vi.mock('../../hooks/useLowPerformanceMode', () => ({
  useLowPerformanceMode: () => perf.low,
}))

vi.mock('../../hooks/useGoldenWisp', () => ({
  useGoldenWisp: () => ({
    wispVisible: false,
    onFightStart: vi.fn(),
    onWispTap: () => false,
    onFightEnd: vi.fn(),
  }),
}))

// Mock monsterVisualScale
vi.mock('../../utils/monsterVisualScale', () => ({
  monsterScaleFor: () => 1,
}))

const ads = vi.hoisted(() => ({ remaining: 3 }))
vi.mock('../../utils/rewardedAdUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../utils/rewardedAdUtils')>()
  return { ...actual, getAdsRemaining: () => ads.remaining }
})

describe('IdleRunnerScene', () => {
  const defaultProps = {
    character: {
      seed: 'test-seed',
      gender: 'male' as const,
      level: 5,
      name: 'Hero',
      experience: 120,
      strength: 8,
      vitality: 7,
      dexterity: 6,
      luck: 5,
      intelligence: 4,
      focus: 5,
      hp: 50,
      maxHp: 50,
      wins: 0,
      losses: 0,
      fightsLeft: 3,
      lastFightReset: Date.now(),
    },
    currentMonster: 'goblin' as const,
    scenePhase: 'running' as const,
    lastCombatResult: null,
    lastCombatXp: 0,
    offlineGains: null,
    onClearOfflineGains: vi.fn(),
    recentLevelUp: null,
    currentStreak: 0,
    streakMilestone: null,
  }

  const renderLevelUpTo = (ui: { rerender: (x: JSX.Element) => void }, to: number) => {
    ui.rerender(
      <IdleRunnerScene {...defaultProps} character={{ ...defaultProps.character, level: to }} />,
    )
  }

  type SceneOverrides = Partial<ComponentProps<typeof IdleRunnerScene>>

  const goToImpact = (ui: ReturnType<typeof render>, overrides: SceneOverrides = {}) => {
    ui.rerender(<IdleRunnerScene {...defaultProps} {...overrides} scenePhase="monster_appears" />)
    ui.rerender(<IdleRunnerScene {...defaultProps} {...overrides} scenePhase="combat" />)
    act(() => {
      vi.advanceTimersByTime(SPRITE_ATTACK_IMPACT_MS)
    })
  }

  const runnerBox = (ui: ReturnType<typeof render>) =>
    ui.container.querySelector('.idle-runner-box') as HTMLElement

  const vibrateMock = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    perf.low = false
    ads.remaining = 3
    clearCosmetics()
    localStorage.clear()
    Object.defineProperty(window.navigator, 'vibrate', {
      value: vibrateMock,
      configurable: true,
    })
    vibrateMock.mockClear()
    sound.playSound.mockClear()
    defaultProps.onClearOfflineGains.mockClear()
  })

  afterEach(() => {
    perf.low = false
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('shows level-up FX when character.level increases', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 6)

    // The level-up glow should be visible
    const container = screen.getByText('LVL 6')
    expect(container).toBeInTheDocument()
    expect(container.className).toContain('levelup-float-lvl')
  })

  it('does not show level-up FX when recentLevelUp is null', () => {
    render(<IdleRunnerScene {...defaultProps} />)

    expect(screen.queryByText(/LVL/)).not.toBeInTheDocument()
  })

  it('shows milestone ceremony for milestone levels', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 10)

    const lvlText = screen.getByText('LVL 10')
    expect(lvlText).toBeInTheDocument()
    // Milestone should render — the float text is present
    expect(screen.getByText('⬆')).toBeInTheDocument()
  })

  it('dismisses level-up FX when clicking on the container', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 6)

    // Level-up FX should be visible initially
    expect(screen.getByText('LVL 6')).toBeInTheDocument()

    // Click on the idle runner box container
    const container = screen.getByText('LVL 6').closest('.idle-runner-box')
    expect(container).not.toBeNull()
    if (container) {
      fireEvent.click(container)
    }

    // Level-up FX should be dismissed immediately
    expect(screen.queryByText('LVL 6')).not.toBeInTheDocument()
  })

  it('dismisses level-up FX after 2000ms auto-dismiss timer', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 6)

    // Level-up FX should be visible initially
    expect(screen.getByText('LVL 6')).toBeInTheDocument()

    // Fast-forward 2000ms
    act(() => {
      vi.advanceTimersByTime(2000)
    })

    // Level-up FX should be dismissed by auto-timer
    expect(screen.queryByText('LVL 6')).not.toBeInTheDocument()
  })

  it('does not render the legacy level-up-pop-overlay class', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 6)
    const { container } = ui as any

    expect(container.querySelector('.level-up-pop-overlay')).toBeNull()
  })

  it('does not render card-shine element', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 6)
    const { container } = ui as any

    expect(container.querySelector('.card-shine')).toBeNull()
  })

  it('shows no Continue button when level-up FX is active (auto-dismiss + tap instead)', () => {
    const ui3 = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui3, 6)

    expect(screen.getByText('LVL 6')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /continue/i })).not.toBeInTheDocument()
  })

  it('delays the combat impact particles until the punch lands', () => {
    const emitSpy = vi.spyOn(ParticleSystem.prototype, 'emit')
    const ui = render(<IdleRunnerScene {...defaultProps} />)

    ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="monster_appears" />)
    ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="combat" />)

    const dealtDamage = () =>
      emitSpy.mock.calls.filter(([type]) => type === 'damage').length

    expect(dealtDamage()).toBe(0)

    act(() => {
      vi.advanceTimersByTime(SPRITE_ATTACK_IMPACT_MS - 1)
    })
    expect(dealtDamage()).toBe(0)

    act(() => {
      vi.advanceTimersByTime(2)
    })
    expect(dealtDamage()).toBe(1)

    emitSpy.mockRestore()
  })

  it('resolves the combat impact immediately when low performance mode disables the attack animation', () => {
    perf.low = true
    const emitSpy = vi.spyOn(ParticleSystem.prototype, 'emit')
    const ui = render(<IdleRunnerScene {...defaultProps} />)

    ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="monster_appears" />)
    ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="combat" />)

    const dealtDamage = () =>
      emitSpy.mock.calls.filter(([type]) => type === 'damage').length

    expect(dealtDamage()).toBe(0)

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(dealtDamage()).toBe(1)

    const flash = ui.container.querySelector('.combat-flash') as HTMLElement | null
    expect(flash?.style.animationDelay).toBe('0ms')

    emitSpy.mockRestore()
  })

  it('renders the offline gains popup with a CLAIM REWARDS button', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={{ fights: 12, xp: 500, levels: 2, essence: 3.5, timeAway: 1800000 }}
      />,
    )

    expect(screen.getByText(/WELCOME BACK/i)).toBeInTheDocument()
    expect(screen.getByText('+500')).toBeInTheDocument()
    expect(screen.getByText(/30m 0s/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /claim rewards/i })).toBeInTheDocument()
  })

  it('shows the return window even with no gains', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={{ fights: 0, xp: 0, levels: 0, essence: 0, timeAway: 60000 }}
      />
    )
    expect(screen.getByText(/WELCOME BACK/i)).toBeInTheDocument()
    expect(screen.getByText(/Nothing accumulated this time/i)).toBeInTheDocument()
  })

  it('dismisses the offline popup when clicking CLAIM REWARDS', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={{ fights: 12, xp: 500, levels: 2, essence: 3.5, timeAway: 1800000 }}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /claim rewards/i }))

    expect(defaultProps.onClearOfflineGains).toHaveBeenCalled()
  })

  it('dismisses the offline popup when tapping it', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={{ fights: 12, xp: 500, levels: 2, essence: 3.5, timeAway: 1800000 }}
      />,
    )

    const popup = screen.getByText(/WELCOME BACK/i).closest('.idle-offline-notification')
    expect(popup).not.toBeNull()
    if (popup) {
      fireEvent.click(popup)
    }

    expect(defaultProps.onClearOfflineGains).toHaveBeenCalled()
  })

  it('does not auto-dismiss the offline popup without a click', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={{ fights: 12, xp: 500, levels: 2, essence: 3.5, timeAway: 1800000 }}
      />,
    )

    expect(screen.getByText(/WELCOME BACK/i)).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(30000)
    })

    expect(screen.getByText(/WELCOME BACK/i)).toBeInTheDocument()
    expect(defaultProps.onClearOfflineGains).not.toHaveBeenCalled()
  })

  const offlineGains = { fights: 12, xp: 500, levels: 2, essence: 3.5, timeAway: 1800000 }

  it('propose le bouton ×2 AVEC PUB quand des pubs sont disponibles', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={offlineGains}
        onDoubleOfflineGains={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: /×2 avec pub/i })).toBeEnabled()
    expect(screen.getByText(/cosmétique · rewarded · opt-in/i)).toBeInTheDocument()
  })

  it('désactive le bouton ×2 quand le cap de pubs est atteint', () => {
    ads.remaining = 0
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={offlineGains}
        onDoubleOfflineGains={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: /×2 avec pub/i })).toBeDisabled()
  })

  it('ne propose jamais le ×2 en plein combat', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        scenePhase="combat"
        offlineGains={offlineGains}
        onDoubleOfflineGains={vi.fn()}
      />,
    )

    expect(screen.queryByRole('button', { name: /×2 avec pub/i })).not.toBeInTheDocument()
  })

  it('double les gains une seule fois puis masque le bouton', async () => {
    const onDouble = vi.fn(() => ({
      status: 'claimed' as const,
      character: defaultProps.character,
      bonusXp: 500,
      bonusEssence: 3.5,
      bonusLevels: 0,
    }))

    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={offlineGains}
        onDoubleOfflineGains={onDouble}
      />,
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /×2 avec pub/i }))
    })

    expect(onDouble).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /×2 avec pub/i })).not.toBeInTheDocument()
    expect(defaultProps.onClearOfflineGains).not.toHaveBeenCalled()
  })

  it('affiche l’erreur de doublement et laisse réessayer', async () => {
    const onDouble = vi.fn(() => ({
      status: 'error' as const,
      error: 'ads_exhausted' as const,
      message: 'Limite de 3 pubs récompensées atteinte pour aujourd’hui. Revenez demain !',
    }))

    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={offlineGains}
        onDoubleOfflineGains={onDouble}
      />,
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /×2 avec pub/i }))
    })

    expect(screen.getByRole('alert')).toHaveTextContent(/limite de 3 pubs/i)
    expect(screen.getByRole('button', { name: /×2 avec pub/i })).toBeInTheDocument()
  })

  const ritualGains = (timeAway: number): ReturnRitualGains => ({
    fights: 12,
    xp: 500,
    levels: 2,
    essence: 3.5,
    timeAway,
  })

  it('garde le popup WELCOME BACK pour une absence de 30 minutes', () => {
    render(
      <IdleRunnerScene {...defaultProps} offlineGains={ritualGains(30 * 60_000)} />,
    )

    expect(screen.getByText(/WELCOME BACK/i)).toBeInTheDocument()
    expect(screen.queryByText('Pendant ton absence')).not.toBeInTheDocument()
  })

  it('affiche la modale de rituel au seuil d une heure', () => {
    render(
      <IdleRunnerScene {...defaultProps} offlineGains={ritualGains(60 * 60_000)} />,
    )

    expect(screen.getByText('Pendant ton absence')).toBeInTheDocument()
    expect(screen.queryByText(/WELCOME BACK/i)).not.toBeInTheDocument()
  })

  it('remplace le popup par la modale pour une absence de deux heures', () => {
    const { container } = render(
      <IdleRunnerScene {...defaultProps} offlineGains={ritualGains(2 * 3_600_000)} />,
    )

    expect(screen.getByText('Pendant ton absence')).toBeInTheDocument()
    expect(screen.getByText('Tu étais absent 2 h')).toBeInTheDocument()
    expect(screen.getByTestId('return-ritual-fights')).toHaveTextContent('12')
    expect(screen.getByTestId('return-ritual-levels')).toHaveTextContent('+2')
    expect(screen.queryByText(/WELCOME BACK/i)).not.toBeInTheDocument()
    expect(container.querySelector('.idle-offline-notification')).toBeNull()
  })

  it('réclame le rituel une seule fois et ferme la modale quand les gains sont effacés', () => {
    const onClear = vi.fn()
    const destroy = vi.spyOn(ParticleSystem.prototype, 'destroy')

    function ControlledScene() {
      const [gains, setGains] = useState<ReturnRitualGains | null>(
        ritualGains(2 * 3_600_000),
      )
      return (
        <IdleRunnerScene
          {...defaultProps}
          offlineGains={gains}
          onClearOfflineGains={() => {
            onClear()
            setGains(null)
          }}
        />
      )
    }

    render(<ControlledScene />)
    fireEvent.click(screen.getByRole('button', { name: /réclamer/i }))

    expect(onClear).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('Pendant ton absence')).not.toBeInTheDocument()
    expect(destroy).toHaveBeenCalled()
    destroy.mockRestore()
  })

  it('mentionne le plafond de huit heures pour une longue absence', () => {
    render(
      <IdleRunnerScene {...defaultProps} offlineGains={ritualGains(9 * 3_600_000)} />,
    )

    expect(screen.getByText('Tu étais absent 8 h')).toBeInTheDocument();
    expect(screen.getByText('8h max prises en compte')).toBeInTheDocument();
  })

  it('propose les rites de retour dans la modale et remonte le choix', () => {
    const onSelect = vi.fn();
    render(
      <IdleRunnerScene
        {...defaultProps}
        offlineGains={ritualGains(2 * 3_600_000)}
        returnRiteOffers={[
          { id: 'fervor', name: 'Ferveur', icon: '✦', description: '+50 % XP', rarity: 'rare', effect: 'xp_boost' },
          { id: 'spoils', name: 'Butin', icon: '💎', description: '+10 essence', rarity: 'epic', effect: 'bonus_loot' },
          { id: 'momentum', name: 'Élan', icon: '⚡', description: '+25 % vitesse', rarity: 'uncommon', effect: 'idle_speed' },
        ]}
        selectedReturnRiteId={null}
        onSelectReturnRite={onSelect}
      />,
    )

    fireEvent.click(screen.getByTestId('return-rite-spoils'));

    expect(onSelect).toHaveBeenCalledWith('spoils');
  })

  it('affiche les buffs de retour actifs hors rituel', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        returnRiteBuffs={{
          xpMultiplier: 1.5,
          xpFightsRemaining: 2,
          damageMultiplier: 1.1,
          damageFightsRemaining: 1,
          idleSpeedMultiplier: 1.25,
          idleSpeedRemainingMs: 90_000,
        }}
      />,
    )

    const chip = screen.getByTestId('idle-rite-buffs');
    expect(chip).toHaveTextContent('✦ 2');
    expect(chip).toHaveTextContent('⚔ 1');
    expect(chip).toHaveTextContent('⚡ 2m');
  })

  it('masque la pastille de buffs quand aucun effet ne reste', () => {
    render(
      <IdleRunnerScene
        {...defaultProps}
        returnRiteBuffs={{
          xpMultiplier: 1,
          xpFightsRemaining: 0,
          damageMultiplier: 1,
          damageFightsRemaining: 0,
          idleSpeedMultiplier: 1,
          idleSpeedRemainingMs: 0,
        }}
      />,
    )

    expect(screen.queryByTestId('idle-rite-buffs')).not.toBeInTheDocument();
  })


  it('exposes level-up FX via data-testid level-up-overlay', () => {    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 6)
    const overlay = screen.getByTestId('level-up-overlay')
    expect(overlay).toBeInTheDocument()
  })

  it('level-up decorative elements do not intercept pointer events', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    renderLevelUpTo(ui, 6)
    const overlay = screen.getByTestId('level-up-overlay')
    const style = window.getComputedStyle(overlay)
    expect(style.pointerEvents).toBe('none')
    const floatText = overlay.querySelector('.levelup-float-text') ?? document.querySelector('.levelup-float-text')
    if (floatText) {
      const floatStyle = window.getComputedStyle(floatText as Element)
      expect(floatStyle.pointerEvents).toBe('none')
    }
    const glow = overlay.querySelector('.idle-levelup-glow') ?? document.querySelector('.idle-levelup-glow')
    if (glow) {
      const glowStyle = window.getComputedStyle(glow as Element)
      expect(glowStyle.pointerEvents).toBe('none')
    }
  })

  it('FIGHT button remains clickable when level-up FX is active', () => {    const onFight = vi.fn()
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    const fightBtn = document.createElement('button')
    fightBtn.className = 'primary-btn giant-btn'
    fightBtn.textContent = 'FIGHT!'
    fightBtn.addEventListener('click', onFight)
    document.body.appendChild(fightBtn)
    renderLevelUpTo(ui, 6)
    expect(screen.getByText('LVL 6')).toBeInTheDocument()
    fireEvent.click(fightBtn)
    expect(onFight).toHaveBeenCalledTimes(1)
    document.body.removeChild(fightBtn)
  })

  it('lets sprite frames drive the loop (no CSS wobble class conflict)', () => {
    const { container } = render(<IdleRunnerScene {...defaultProps} />)
    const slot = container.querySelector('.idle-character-slot')
    expect(slot).not.toBeNull()
    expect(slot?.classList.contains('anim-frames')).toBe(true)
  })

  it('does not remount or pause JS-driven .anim-frames character slot across watchdog ticks', () => {
    const { container } = render(<IdleRunnerScene {...defaultProps} />)
    const initialSlot = container.querySelector('.idle-character-slot')
    expect(initialSlot).not.toBeNull()

    act(() => {
      vi.advanceTimersByTime(6500)
    })

    const currentSlot = container.querySelector('.idle-character-slot')
    expect(currentSlot).toBe(initialSlot)
    expect(currentSlot?.classList.contains('anim-paused')).toBe(false)
  })

  it('keeps attacking lunge active past sprite impact (620ms) without remounting on cycle end', () => {
    const ui = render(<IdleRunnerScene {...defaultProps} />)
    const initialSlot = ui.container.querySelector('.idle-character-slot')

    ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="combat" />)
    expect(ui.container.querySelector('.idle-character-slot')?.classList.contains('attacking')).toBe(true)

    act(() => {
      vi.advanceTimersByTime(SPRITE_ATTACK_IMPACT_MS + 10)
    })
    expect(ui.container.querySelector('.idle-character-slot')?.classList.contains('attacking')).toBe(true)

    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(ui.container.querySelector('.idle-character-slot')?.classList.contains('attacking')).toBe(false)

    ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="result" lastCombatResult="win" />)
    ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="running" lastCombatResult={null} />)
    expect(ui.container.querySelector('.idle-character-slot')).toBe(initialSlot)
  })

  it('n’émet aucun trail sans cosmétique équipé', () => {
    const emitSpy = vi.spyOn(ParticleSystem.prototype, 'emit')
    render(<IdleRunnerScene {...defaultProps} />)

    act(() => {
      vi.advanceTimersByTime(2100)
    })

    expect(emitSpy).not.toHaveBeenCalled()
    emitSpy.mockRestore()
  })

  it('émet le trail équipé à intervalle régulier', () => {
    grantCosmetic('test-seed', 'trail_sparks')
    equipCosmetic('test-seed', 'trail_sparks')
    const emitSpy = vi.spyOn(ParticleSystem.prototype, 'emit')
    render(<IdleRunnerScene {...defaultProps} />)

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(emitSpy).toHaveBeenCalledWith('spark', expect.any(Number), expect.any(Number), 2)
    const firstBurst = emitSpy.mock.calls.length

    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(emitSpy.mock.calls.length).toBeGreaterThan(firstBurst)
    emitSpy.mockRestore()
  })

  it('utilise le type de particule de la trail équipée', () => {
    grantCosmetic('test-seed', 'trail_ash')
    equipCosmetic('test-seed', 'trail_ash')
    const emitSpy = vi.spyOn(ParticleSystem.prototype, 'emit')
    render(<IdleRunnerScene {...defaultProps} />)

    act(() => {
      vi.advanceTimersByTime(700)
    })

    expect(emitSpy).toHaveBeenCalledWith('dust', expect.any(Number), expect.any(Number), 2)
    emitSpy.mockRestore()
  })

  it('suspend le trail quand la scène est en pause', () => {
    grantCosmetic('test-seed', 'trail_sparks')
    equipCosmetic('test-seed', 'trail_sparks')
    const emitSpy = vi.spyOn(ParticleSystem.prototype, 'emit')
    render(<IdleRunnerScene {...defaultProps} paused />)

    act(() => {
      vi.advanceTimersByTime(2100)
    })

    expect(emitSpy).not.toHaveBeenCalled()
    emitSpy.mockRestore()
  })

  it('arrête proprement le trail au démontage', () => {
    grantCosmetic('test-seed', 'trail_sparks')
    equipCosmetic('test-seed', 'trail_sparks')
    const emitSpy = vi.spyOn(ParticleSystem.prototype, 'emit')
    const ui = render(<IdleRunnerScene {...defaultProps} />)

    act(() => {
      vi.advanceTimersByTime(700)
    })
    const callsBeforeUnmount = emitSpy.mock.calls.length

    ui.unmount()
    act(() => {
      vi.advanceTimersByTime(2100)
    })

    expect(emitSpy.mock.calls.length).toBe(callsBeforeUnmount)
    emitSpy.mockRestore()
  })

  describe('combat juice', () => {
    it('applique un hit-stop de 30 ms sur un coup léger', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5)
      const ui = render(<IdleRunnerScene {...defaultProps} />)

      goToImpact(ui)

      const box = runnerBox(ui)
      expect(box.classList.contains('hit-stop')).toBe(true)
      act(() => { vi.advanceTimersByTime(29) })
      expect(box.classList.contains('hit-stop')).toBe(true)
      act(() => { vi.advanceTimersByTime(1) })
      expect(box.classList.contains('hit-stop')).toBe(false)
    })

    it('applique un hit-stop de 50 ms sur un coup critique', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.1)
      const ui = render(<IdleRunnerScene {...defaultProps} />)

      goToImpact(ui)

      const box = runnerBox(ui)
      expect(box.classList.contains('hit-stop')).toBe(true)
      act(() => { vi.advanceTimersByTime(49) })
      expect(box.classList.contains('hit-stop')).toBe(true)
      act(() => { vi.advanceTimersByTime(1) })
      expect(box.classList.contains('hit-stop')).toBe(false)
    })

    it('ne déclenche ni hit-stop ni haptique en mode basse performance', () => {
      perf.low = true
      const ui = render(<IdleRunnerScene {...defaultProps} />)

      goToImpact(ui)

      expect(runnerBox(ui).classList.contains('hit-stop')).toBe(false)
      expect(vibrateMock).not.toHaveBeenCalled()
    })

    it('ne déclenche pas de hit-stop quand la scène est en pause', () => {
      const ui = render(<IdleRunnerScene {...defaultProps} paused />)

      goToImpact(ui, { paused: true })

      expect(runnerBox(ui).classList.contains('hit-stop')).toBe(false)
      expect(sound.playSound).not.toHaveBeenCalled()
      expect(vibrateMock).not.toHaveBeenCalled()
    })

    it('secoue l’écran uniquement sur le KO, en 120 ms et de façon directionnelle', () => {
      const ui = render(<IdleRunnerScene {...defaultProps} />)

      ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="result" lastCombatResult="lose" />)
      expect(runnerBox(ui).classList.contains('shake-screen')).toBe(false)

      ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="result" lastCombatResult="win" />)
      const box = runnerBox(ui)
      expect(box.classList.contains('shake-screen')).toBe(true)
      expect(box.style.getPropertyValue('--shake-dir')).toBe('-1')

      act(() => { vi.advanceTimersByTime(119) })
      expect(box.classList.contains('shake-screen')).toBe(true)
      act(() => { vi.advanceTimersByTime(1) })
      expect(box.classList.contains('shake-screen')).toBe(false)
    })

    it('ne secoue pas l’écran en mode basse performance', () => {
      perf.low = true
      const ui = render(<IdleRunnerScene {...defaultProps} />)

      ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="result" lastCombatResult="win" />)

      expect(runnerBox(ui).classList.contains('shake-screen')).toBe(false)
      expect(vibrateMock).not.toHaveBeenCalled()
    })

    it('joue les SFX de hit, KO et level-up', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5)
      const ui = render(<IdleRunnerScene {...defaultProps} />)

      goToImpact(ui)
      expect(sound.playSound).toHaveBeenCalledWith('hit')

      ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="result" lastCombatResult="win" />)
      expect(sound.playSound).toHaveBeenCalledWith('victory')

      renderLevelUpTo(ui, 6)
      expect(sound.playSound).toHaveBeenCalledWith('levelup')
    })

    it('déclenche des vibrations courtes sur hit, KO et level-up', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5)
      const ui = render(<IdleRunnerScene {...defaultProps} />)

      goToImpact(ui)
      expect(vibrateMock).toHaveBeenCalledWith(10)

      ui.rerender(<IdleRunnerScene {...defaultProps} scenePhase="result" lastCombatResult="win" />)
      expect(vibrateMock).toHaveBeenCalledWith(20)

      renderLevelUpTo(ui, 6)
      expect(vibrateMock).toHaveBeenCalledWith([10, 30, 10])
    })
  })
})
