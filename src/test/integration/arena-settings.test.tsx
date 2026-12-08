import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Arena from '../../pages/Arena'
import { useGame } from '../../context/GameContext'
import { useConnectionGate } from '../../hooks/useConnectionGate'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import { Character } from '../../types/Character'
import { assignRival, clearRival } from '../../utils/rivalUtils'
import { renderWithRouter } from '../utils/router'

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}))

vi.mock('../../hooks/useConnectionGate', () => ({
  useConnectionGate: vi.fn(),
}))

vi.mock('../../hooks/useOnlineStatus', () => ({
  useOnlineStatus: vi.fn(),
}))

vi.mock('../../hooks/useNotification', () => ({
  useNotification: () => ({ notify: vi.fn(), dismiss: vi.fn(), clear: vi.fn() }),
}))

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>
const mockUseConnectionGate = useConnectionGate as unknown as ReturnType<typeof vi.fn>
const mockUseOnlineStatus = useOnlineStatus as unknown as ReturnType<typeof vi.fn>

const mockCharacter: Character = {
  seed: 'test-seed',
  name: 'Auto Hero',
  gender: 'male',
  level: 25,
  experience: 160,
  strength: 8,
  vitality: 7,
  dexterity: 6,
  luck: 5,
  intelligence: 4,
  focus: 5,
  hp: 45,
  maxHp: 45,
  wins: 2,
  losses: 1,
  fightsLeft: 3,
  lastFightReset: Date.now(),
  id: 'auto-id',
  isBot: false,
  autoMode: false,
  fightHistory: [
    {
      date: Date.now() - 60_000,
      opponentName: 'RIVAL',
      won: true,
      xpGained: 100,
    },
  ],
  incomingFightHistory: [
    {
      date: Date.now() - 30_000,
      attackerName: 'NIGHT HUNTER',
      attackerIsBot: true,
      won: false,
      source: 'bot',
    },
  ],
}

describe('Arena settings modal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    clearRival()
    mockUseOnlineStatus.mockReturnValue(true)
    mockUseConnectionGate.mockReturnValue({
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      closeModal: vi.fn(),
      connectionModal: { open: false, message: '' },
    })
    mockUseGame.mockReturnValue({
      activeCharacter: mockCharacter,
      logout: vi.fn(),
      useFight: vi.fn(),
      findOpponent: vi.fn(),
      lastXpGain: null,
      lastLevelUp: null,
      clearXpNotifications: vi.fn(),
      dbAvailable: true,
      retryConnection: vi.fn(),
      allocateStatPoint: vi.fn(),
      rollLootbox: vi.fn(),
      startMatchmaking: vi.fn(),
      setAutoMode: vi.fn().mockResolvedValue(mockCharacter),
      deleteCharacter: vi.fn().mockResolvedValue(true),
    })
  })

  it('opens settings modal when gear is clicked', () => {
    const { getByLabelText, getByText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    expect(getByText('SETTINGS')).toBeInTheDocument()
  })

  it('toggles auto mode when switch is clicked', async () => {
    const { getByLabelText, getByRole } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    const autoSwitch = getByRole('switch', { name: 'Auto mode' })

    await act(async () => {
      fireEvent.click(autoSwitch)
    })

    const { setAutoMode } = mockUseGame.mock.results[0].value
    expect(setAutoMode).toHaveBeenCalledWith(true)
  })

  it('renders auto mode as enabled from character state', () => {
    mockUseGame.mockReturnValue({
      activeCharacter: { ...mockCharacter, autoMode: true },
      logout: vi.fn(),
      useFight: vi.fn(),
      findOpponent: vi.fn(),
      lastXpGain: null,
      lastLevelUp: null,
      clearXpNotifications: vi.fn(),
      dbAvailable: true,
      retryConnection: vi.fn(),
      allocateStatPoint: vi.fn(),
      rollLootbox: vi.fn(),
      startMatchmaking: vi.fn(),
      setAutoMode: vi.fn().mockResolvedValue({ ...mockCharacter, autoMode: true }),
      deleteCharacter: vi.fn().mockResolvedValue(true),
    })

    const { getByLabelText, getByRole } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    expect(getByRole('switch', { name: 'Auto mode' })).toHaveAttribute('aria-checked', 'true')
  })

  it('opens combat logs within settings', () => {
    const { getByLabelText, getByText, queryByText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(getByText('VIEW LOGS'))

    expect(getByText('COMBAT LOGS')).toBeInTheDocument()
    expect(queryByText('SETTINGS')).toBeNull()
  })

  it('requires confirmation before deleting character', async () => {
    const { getByLabelText, getByText, queryByText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    const deleteButton = getByText('DELETE')
    fireEvent.click(deleteButton)

    expect(queryByText('CONFIRM DELETE')).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(getByText('CONFIRM DELETE'))
    })

    const { deleteCharacter } = mockUseGame.mock.results[0].value
    expect(deleteCharacter).toHaveBeenCalled()
  })

  it('opens the season pass and claims a reachable tier', () => {
    const season = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    const storageKey = `pass_progress_${season}_auto-id`
    localStorage.setItem(storageKey, JSON.stringify({ xp: 100, claimed: [] }))

    const { getByLabelText, getByText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(screen.getByRole('button', { name: 'Season pass' }))

    expect(getByText(/MASTERY PASS/)).toBeInTheDocument()
    expect(getByText(/Tier \d+ \/ 30/)).toBeInTheDocument()
    expect(screen.getByTestId('pass-premium-badge')).toBeInTheDocument()
    expect(screen.getByText('MISSIONS DE SAISON')).toBeInTheDocument()
    expect(screen.getByText('TRACK PREMIUM')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Claim tier 1' }))

    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    expect(stored.claimed).toContain(1)
  })

  it('resets the season pass after confirmation', () => {
    const season = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    const storageKey = `pass_progress_${season}_auto-id`
    localStorage.setItem(storageKey, JSON.stringify({ xp: 360, claimed: [1, 2] }))

    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(screen.getByRole('button', { name: 'Season pass' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset season' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reset season' }))

    const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    expect(stored.xp).toBe(0)
    expect(stored.claimed).toEqual([])
  })

  it('shows a Hall of Fame button in the PVP tab', async () => {
    const { getByRole } = renderWithRouter(<Arena />)

    const user = userEvent.setup()
    await user.click(screen.getAllByRole('tab', { name: /PVP/ })[0])

    expect(getByRole('button', { name: /HALL OF FAME/i })).toBeInTheDocument()
  })

  it('shows the rival banner in the PVP tab and wires the revenge CTA', async () => {
    assignRival({ id: 'bot-kael', name: 'Kael', seed: 'seed-kael', gender: 'male', level: 25 })

    renderWithRouter(<Arena />)

    const user = userEvent.setup()
    await user.click(screen.getAllByRole('tab', { name: /PVP/ })[0])

    expect(screen.getByText('RIVAL: Kael')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'REVANCHE' }))
    await waitFor(() =>
      expect(mockUseGame.mock.results[0].value.startMatchmaking).toHaveBeenCalled(),
    )
  })

  it('shows the PvP & defense feed above the fight button with rewards', async () => {
    const { container, getByText, getAllByText } = renderWithRouter(<Arena />)

    const user = userEvent.setup()
    await user.click(screen.getAllByRole('tab', { name: /PVP/ })[0])

    const feed = container.querySelector('.pvp-feed')
    const fightButton = container.querySelector('.fight-btn')

    expect(feed).not.toBeNull()
    expect(fightButton).not.toBeNull()
    // DOM order drives the layout: the log must sit above the FIGHT button.
    expect(
      feed!.compareDocumentPosition(fightButton!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    expect(getByText('PVP & DEFENSE LOG')).toBeInTheDocument()
    expect(getByText('RIVAL')).toBeInTheDocument()
    expect(getByText('NIGHT HUNTER')).toBeInTheDocument()
    expect(getByText('ATTACK')).toBeInTheDocument()
    expect(getByText('DEFENSE')).toBeInTheDocument()
    expect(getByText('BREACHED')).toBeInTheDocument()
    expect(getAllByText('+100 XP').length).toBeGreaterThan(0)
  })

  it('hides attacker type labels in combat logs', async () => {
    const { getByLabelText, getByText, queryByText } = renderWithRouter(<Arena />)

    const user = userEvent.setup()
    const pvpToggle = screen.getAllByRole('tab', { name: /PVP/ })[0]
    await user.click(pvpToggle)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(getByText('VIEW LOGS'))

    expect(getByText('ATTACKED BY NIGHT HUNTER')).toBeInTheDocument()
    expect(queryByText(/\[BOT\]/i)).toBeNull()
    expect(queryByText(/\[PLAYER\]/i)).toBeNull()
    expect(screen.getAllByText('+100 XP').length).toBeGreaterThan(0)
  })

  it('disables fight button and shows AUTO MODE when auto mode is on', async () => {
    mockUseGame.mockReturnValue({
      activeCharacter: { ...mockCharacter, autoMode: true },
      logout: vi.fn(),
      useFight: vi.fn(),
      findOpponent: vi.fn(),
      lastXpGain: null,
      lastLevelUp: null,
      clearXpNotifications: vi.fn(),
      dbAvailable: true,
      retryConnection: vi.fn(),
      allocateStatPoint: vi.fn(),
      rollLootbox: vi.fn(),
      startMatchmaking: vi.fn(),
      setAutoMode: vi.fn().mockResolvedValue({ ...mockCharacter, autoMode: true }),
      deleteCharacter: vi.fn().mockResolvedValue(true),
    })

    const { getByRole } = renderWithRouter(<Arena />)

    const user = userEvent.setup()
    const pvpToggle = screen.getAllByRole('tab', { name: /PVP/ })[0]
    await user.click(pvpToggle)

    const fightButton = getByRole('button', { name: 'AUTO MODE' })
    expect(fightButton).toBeDisabled()
  })

  it('shows FIGHT! when auto mode is off and has energy', async () => {
    const { getByRole } = renderWithRouter(<Arena />)

    const user = userEvent.setup()
    const pvpToggle = screen.getAllByRole('tab', { name: /PVP/ })[0]
    await user.click(pvpToggle)

    const fightButton = getByRole('button', { name: 'FIGHT!' })
    expect(fightButton).not.toBeDisabled()
  })

  it('exposes the x1, x2 and x4 speed dial from settings', () => {
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))

    const dial = screen.getByRole('radiogroup', { name: 'Combat speed' })
    expect(dial).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Combat speed x1' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Combat speed x2' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('radio', { name: 'Combat speed x4' })).toHaveAttribute('aria-checked', 'false')
  })

  it('selects x4 from the speed dial and persists the choice', () => {
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(screen.getByRole('radio', { name: 'Combat speed x4' }))

    expect(screen.getByRole('radio', { name: 'Combat speed x4' })).toHaveAttribute('aria-checked', 'true')
    expect(JSON.parse(localStorage.getItem('bitbrawler_combat_speed') ?? '')).toBe(4)
  })

  it('starts combat speed from persisted value', () => {
    localStorage.setItem('bitbrawler_combat_speed', JSON.stringify(4))
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))

    expect(screen.getByRole('radio', { name: 'Combat speed x4' })).toHaveAttribute('aria-checked', 'true')
  })

  it('opens companion view from settings', () => {
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(screen.getByRole('button', { name: 'Companion' }))

    expect(screen.getByText('COMPANION')).toBeInTheDocument()
    expect(screen.getByTestId('companion-panel')).toBeInTheDocument()
  })
})

describe('Arena settings modal — Pixel Rebirth', () => {
  const mockGame = (overrides: Record<string, unknown> = {}) => ({
    activeCharacter: mockCharacter,
    logout: vi.fn(),
    useFight: vi.fn(),
    useBossFight: vi.fn(),
    findOpponent: vi.fn(),
    lastXpGain: null,
    clearXpNotifications: vi.fn(),
    dbAvailable: true,
    rollLootbox: vi.fn(),
    startMatchmaking: vi.fn(),
    setAutoMode: vi.fn().mockResolvedValue(mockCharacter),
    deleteCharacter: vi.fn().mockResolvedValue(true),
    setCharacter: vi.fn(),
    saveStatAllocations: vi.fn(),
    saveEquipment: vi.fn(),
    syncCharacterToBackend: vi.fn(),
    performRebirth: vi.fn().mockResolvedValue(true),
    ...overrides,
  })

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    clearRival()
    mockUseOnlineStatus.mockReturnValue(true)
    mockUseConnectionGate.mockReturnValue({
      ensureConnection: vi.fn().mockResolvedValue(true),
      openModal: vi.fn(),
      closeModal: vi.fn(),
      connectionModal: { open: false, message: '' },
    })
    mockUseGame.mockReturnValue(mockGame())
  })

  it('masque Pixel Rebirth sous le niveau 40', () => {
    mockUseGame.mockReturnValue(
      mockGame({ activeCharacter: { ...mockCharacter, level: 39 } }),
    )
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))

    expect(screen.queryByRole('button', { name: 'Pixel Rebirth' })).not.toBeInTheDocument()
  })

  it('affiche les Soul Embers, les rebirths et le bonus XP dans le header', () => {
    mockUseGame.mockReturnValue(
      mockGame({
        activeCharacter: { ...mockCharacter, level: 40, soulEmbers: 8, rebirthCount: 2 },
      }),
    )
    renderWithRouter(<Arena />)

    expect(
      screen.getByTitle('Soul Embers: 8 · Rebirths: 2 · Bonus XP: +80%'),
    ).toBeInTheDocument()
  })

  it('confirme un rebirth et revient aux réglages au succès', async () => {
    const performRebirth = vi.fn().mockResolvedValue(true)
    mockUseGame.mockReturnValue(
      mockGame({ activeCharacter: { ...mockCharacter, level: 40 }, performRebirth }),
    )
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(screen.getByRole('button', { name: 'Pixel Rebirth' }))
    fireEvent.click(screen.getByRole('button', { name: 'REBIRTH' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'CONFIRMER' }))
    })

    expect(performRebirth).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'REBIRTH' })).not.toBeInTheDocument()
    expect(screen.getByText('SETTINGS')).toBeInTheDocument()
  })

  it('garde la confirmation ouverte quand le rebirth échoue', async () => {
    const performRebirth = vi.fn().mockResolvedValue(false)
    mockUseGame.mockReturnValue(
      mockGame({ activeCharacter: { ...mockCharacter, level: 40 }, performRebirth }),
    )
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(screen.getByRole('button', { name: 'Pixel Rebirth' }))
    fireEvent.click(screen.getByRole('button', { name: 'REBIRTH' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'CONFIRMER' }))
    })

    expect(performRebirth).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog', { name: 'REBIRTH' })).toBeInTheDocument()
  })

  it('bloque une seconde confirmation pendant l’appel', async () => {
    let resolveRebirth: (value: boolean) => void = () => {}
    const performRebirth = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveRebirth = resolve
        }),
    )
    mockUseGame.mockReturnValue(
      mockGame({ activeCharacter: { ...mockCharacter, level: 40 }, performRebirth }),
    )
    const { getByLabelText } = renderWithRouter(<Arena />)

    fireEvent.click(getByLabelText('Settings'))
    fireEvent.click(screen.getByRole('button', { name: 'Pixel Rebirth' }))
    fireEvent.click(screen.getByRole('button', { name: 'REBIRTH' }))
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'CONFIRMER' }))
    })

    expect(performRebirth).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'CONFIRMER' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'CONFIRMER' }))
    expect(performRebirth).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveRebirth(true)
    })
  })
})
