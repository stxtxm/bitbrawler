import { describe, it, expect, vi } from 'vitest'

vi.mock('playwright', () => ({ chromium: { launch: vi.fn() } }))

interface FakeElement {
  isVisible: (options?: { timeout?: number }) => Promise<boolean>
  textContent: () => Promise<string>
  click: () => Promise<void>
  waitFor: (options?: { state?: string; timeout?: number }) => Promise<void>
}

interface FakeLocator {
  first: () => FakeElement
  count: () => Promise<number>
  nth: (index: number) => FakeElement
}

type LocatorRegistry = Record<string, FakeElement[]>

interface OfflineGainsResult {
  notification_shown: boolean
  modal: 'return-ritual' | 'offline-notification' | null
  offline_time: string | null
  fights: number | null
  xp_gained: number | null
  essence_gained: number | null
  levels_gained: number | null
  claimed: boolean
}

type CheckOfflineGains = (page: unknown, runKey: string) => Promise<OfflineGainsResult>

async function loadCheckOfflineGains(): Promise<CheckOfflineGains> {
  const mod = await import('../../../qa/qa-bot.mjs')
  return mod.checkOfflineGains as CheckOfflineGains
}

const hiddenElement = (): FakeElement => ({
  isVisible: async () => false,
  textContent: async () => '',
  click: async () => {},
  waitFor: async () => {
    throw new Error('not found')
  },
})

const visibleElement = (text = '', onClick?: () => void): FakeElement => ({
  isVisible: async () => true,
  textContent: async () => text,
  click: async () => onClick?.(),
  waitFor: async () => {},
})

function makePage(registry: LocatorRegistry) {
  return {
    reload: vi.fn().mockResolvedValue(undefined),
    waitForTimeout: vi.fn().mockResolvedValue(undefined),
    screenshot: vi.fn().mockResolvedValue(undefined),
    locator: vi.fn().mockImplementation((selector: string): FakeLocator => {
      const elements = registry[selector] ?? []
      return {
        first: () => elements[0] ?? hiddenElement(),
        count: async () => elements.length,
        nth: (index: number) => elements[index] ?? hiddenElement(),
      }
    }),
  }
}

describe('QA bot checkOfflineGains', () => {
  it('capture les gains du Return Ritual puis clique RÉCLAMER', async () => {
    const checkOfflineGains = await loadCheckOfflineGains()
    let claimed = false
    const waits: number[] = []
    const registry: LocatorRegistry = {
      '.return-ritual-modal': [
        {
          isVisible: async () => true,
          textContent: async () => '',
          click: async () => {},
          waitFor: async ({ state } = {}) => {
            if (state === 'detached' && !claimed) throw new Error('still mounted')
          },
        },
      ],
      '.return-ritual-window': [visibleElement('Tu étais absent 3 h 15 min')],
      '[data-testid="return-ritual-fights"]': [visibleElement('12')],
      '[data-testid="return-ritual-xp"]': [visibleElement('345')],
      '[data-testid="return-ritual-essence"]': [visibleElement('6.5')],
      '[data-testid="return-ritual-levels"]': [visibleElement('+2')],
      '.return-ritual-claim': [
        visibleElement('RÉCLAMER', () => {
          claimed = true
        }),
      ],
    }
    const page = makePage(registry)
    page.waitForTimeout.mockImplementation(async (ms: number) => {
      waits.push(ms)
    })

    const result = await checkOfflineGains(page, 'qa-test')

    expect(result).toMatchObject({
      notification_shown: true,
      modal: 'return-ritual',
      offline_time: '3 h 15 min',
      fights: 12,
      xp_gained: 345,
      essence_gained: 6.5,
      levels_gained: 2,
      claimed: true,
    })
    expect(claimed).toBe(true)
    expect(waits.some(ms => ms >= 1200)).toBe(true)
    expect(page.screenshot).toHaveBeenCalledWith({
      path: expect.stringContaining('return-ritual'),
    })
  })

  it('garde le popup offline classique en dessous d une heure d absence', async () => {
    const checkOfflineGains = await loadCheckOfflineGains()
    let claimed = false
    const registry: LocatorRegistry = {
      '.idle-offline-notification': [visibleElement()],
      '.offline-time': [visibleElement('⏰ 2h 05m')],
      '.offline-stat-value': [
        visibleElement('120'),
        visibleElement('4.25'),
        visibleElement('3'),
        visibleElement('+1'),
      ],
      '.offline-stat-label': [
        visibleElement('XP'),
        visibleElement('ESSENCE'),
        visibleElement('FIGHTS'),
        visibleElement('LEVELS'),
      ],
      '.offline-claim-btn': [
        visibleElement('CLAIM', () => {
          claimed = true
        }),
      ],
    }
    const page = makePage(registry)

    const result = await checkOfflineGains(page, 'qa-test')

    expect(result).toMatchObject({
      notification_shown: true,
      modal: 'offline-notification',
      offline_time: '⏰ 2h 05m',
      fights: 3,
      xp_gained: 120,
      essence_gained: 4.25,
      levels_gained: 1,
      claimed: true,
    })
    expect(claimed).toBe(true)
  })

  it('ne signale rien quand aucune modale offline n est affichée', async () => {
    const checkOfflineGains = await loadCheckOfflineGains()
    const page = makePage({})

    const result = await checkOfflineGains(page, 'qa-test')

    expect(result).toEqual({
      notification_shown: false,
      modal: null,
      offline_time: null,
      fights: null,
      xp_gained: null,
      essence_gained: null,
      levels_gained: null,
      claimed: false,
    })
  })
})
