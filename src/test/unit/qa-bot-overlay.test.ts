import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const source = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf8')

describe('QA bot combat-overlay / Settings click guard', () => {
  it('waitForCombatOverlayHidden exige non-visible ET non-interceptant', () => {
    expect(source).toContain('export async function waitForCombatOverlayHidden(page)')
    expect(source).toContain('.combat-overlay')
    expect(source).toContain("state: 'hidden'")
    expect(source).toContain('pointerEvents')
    expect(source).toContain('return !visible && !intercepts')
  })

  it('syncAutoMode attend overlay + dismiss avant clic Settings, non bloquant', () => {
    const block = source.slice(source.indexOf('async function syncAutoMode'), source.indexOf('async function syncAutoMode') + 1500)
    expect(block).toContain('await dismissModals(page)')
    expect(block).toContain('await waitForCombatOverlayHidden(page)')
    expect(block.indexOf('await waitForCombatOverlayHidden(page)')).toBeLessThan(block.indexOf('await settingsBtn.click'))
    expect(block).toContain('non bloquant')
  })

  it('ensureCombatSpeed2x attend overlay + dismiss avant clic Settings, non bloquant', () => {
    const block = source.slice(source.indexOf('async function ensureCombatSpeed2x'), source.indexOf('async function ensureCombatSpeed2x') + 1800)
    expect(block).toContain('await dismissModals(page)')
    expect(block).toContain('await waitForCombatOverlayHidden(page)')
    expect(block.indexOf('await waitForCombatOverlayHidden(page)')).toBeLessThan(block.indexOf('await settingsBtn.click'))
    expect(block).toContain('non bloquant')
  })
})
