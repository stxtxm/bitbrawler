import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

vi.mock('playwright', () => ({ chromium: { launch: vi.fn() } }))

type WaitForOverlay = (page: unknown) => Promise<boolean>

async function loadWaitForCombatOverlayHidden(): Promise<WaitForOverlay> {
  const mod = await import('../../../qa/qa-bot.mjs')
  return mod.waitForCombatOverlayHidden as WaitForOverlay
}

const source = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf8')

type OverlayState = { present: boolean; visible: boolean; intercepts: boolean }

function makePage(state: OverlayState, clickImpl?: () => Promise<void>) {
  const clicks: string[] = []
  const settingsBtn = {
    isVisible: vi.fn().mockResolvedValue(true),
    click: vi.fn().mockImplementation(async () => {
      clicks.push('settings')
      if (clickImpl) await clickImpl()
    }),
  }
  const page = {
    clicks,
    settingsBtn,
    waitForSelector: vi.fn().mockImplementation(async (_selector: string, opts: { state?: string }) => {
      if (opts?.state === 'hidden' && state.present && state.visible) {
        throw new Error('Timeout')
      }
      if (opts?.state === 'detached' && state.present) {
        throw new Error('Timeout')
      }
      return true
    }),
    waitForTimeout: vi.fn().mockImplementation(async () => {
      if (state.present && !state.visible && !state.intercepts) state.present = false
    }),
    evaluate: vi.fn().mockImplementation(async () => {
      if (!state.present) return true
      return !state.visible && !state.intercepts
    }),
    keyboard: { press: vi.fn().mockResolvedValue(undefined) },
    locator: vi.fn().mockImplementation((selector: string) => {
      if (selector.includes('aria-label="Settings"')) return { first: () => settingsBtn }
      return {
        first: () => ({
          isVisible: vi.fn().mockResolvedValue(false),
          click: vi.fn().mockResolvedValue(undefined),
        }),
      }
    }),
    waitForSelectorResult: true,
  }
  return page
}

describe('QA bot combat-overlay / Settings click guard', () => {
  it('waitForCombatOverlayHidden exige hidden, détaché du DOM et non-interceptant', () => {
    expect(source).toContain('export async function waitForCombatOverlayHidden(page)')
    expect(source).toContain("state: 'hidden'")
    expect(source).toContain("state: 'detached'")
    expect(source).toContain('pointerEvents')
    expect(source).toContain('return !visible && !intercepts')
  })

  it('attend que l overlay soit caché/détaché avant de considérer le clic sûr', async () => {
    const waitForCombatOverlayHidden = await loadWaitForCombatOverlayHidden()
    const state: OverlayState = { present: true, visible: true, intercepts: true }
    const page = makePage(state)
    const pending = waitForCombatOverlayHidden(page)
    await Promise.resolve()
    state.visible = false
    state.intercepts = false
    state.present = false
    const gone = await pending
    expect(gone).toBe(true)
  })

  it('retourne false si overlay reste interceptant après timeout raisonnable', async () => {
    vi.useFakeTimers()
    const waitForCombatOverlayHidden = await loadWaitForCombatOverlayHidden()
    const state: OverlayState = { present: true, visible: false, intercepts: true }
    const page = makePage(state)
    page.waitForTimeout = vi.fn().mockImplementation(async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms)
    })
    const pending = waitForCombatOverlayHidden(page)
    await vi.advanceTimersByTimeAsync(6000)
    await expect(pending).resolves.toBe(false)
    vi.useRealTimers()
  })

  it('syncAutoMode attend overlay + dismiss avant clic Settings, non bloquant', () => {
    const block = source.slice(source.indexOf('async function syncAutoMode'), source.indexOf('async function syncAutoMode') + 1800)
    expect(block).toContain('await dismissModals(page)')
    expect(block).toContain('await waitForCombatOverlayHidden(page)')
    expect(block.indexOf('await waitForCombatOverlayHidden(page)')).toBeLessThan(block.indexOf('await settingsBtn.click'))
    expect(block).toContain('non bloquant')
    expect(block).toContain('catch')
  })

  it('ensureCombatSpeed2x attend overlay + dismiss avant clic Settings, non bloquant', () => {
    const block = source.slice(source.indexOf('async function ensureCombatSpeed2x'), source.indexOf('async function ensureCombatSpeed2x') + 1800)
    expect(block).toContain('await dismissModals(page)')
    expect(block).toContain('await waitForCombatOverlayHidden(page)')
    expect(block.indexOf('await waitForCombatOverlayHidden(page)')).toBeLessThan(block.indexOf('await settingsBtn.click'))
    expect(block).toContain('non bloquant')
    expect(block).toContain('catch')
  })

  it('la capture post-combat garde xp et durée dans le record produit', () => {
    const fightBlock = source.slice(source.indexOf('const thisFightData = {'), source.indexOf('const thisFightData = {') + 600)
    expect(fightBlock).toContain('xp: xpGained')
    expect(fightBlock).toContain('fight_duration_ms: fightDuration')
    const durationAssign = source.slice(source.indexOf('const fightDuration = Date.now() - fightStart'), source.indexOf('const fightDuration = Date.now() - fightStart') + 120)
    expect(durationAssign).toContain('Date.now() - fightStart')
  })
})
