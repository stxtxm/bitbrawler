import { chromium } from 'playwright'
import { mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT = join(__dirname, 'qa', 'screenshots', 'ui-pass')
mkdirSync(OUT, { recursive: true })

const BASE = 'http://localhost:3000'

const CHARACTER = {
  id: 'qa-ui-pass-0001',
  name: 'PIXELQA',
  gender: 'male',
  seed: 1337,
  appearance: { skin: 0, hair: 1, eyes: 0, build: 'standard' },
  level: 12,
  hp: 240,
  maxHp: 240,
  strength: 18,
  vitality: 16,
  dexterity: 14,
  luck: 12,
  intelligence: 10,
  focus: 10,
  experience: 5000,
  wins: 34,
  losses: 12,
  fightsLeft: 5,
  lastFightReset: Date.now(),
  fightHistory: [],
  foughtToday: [],
  statPoints: 3,
  inventory: [],
  lastLootRoll: 0,
  incomingFightHistory: [],
  isBot: false,
  essence: 42.5,
  equippedItems: { weapon: null, armor: null, accessory: null },
}

const browser = await chromium.launch({ headless: true })
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 })
await ctx.addInitScript((char) => {
  try { localStorage.setItem('bitbrawler_active_char', JSON.stringify(char)) } catch {}
}, CHARACTER)
const page = await ctx.newPage()
page.on('pageerror', e => console.log('PAGEERROR', e.message))

const shot = async (name) => {
  await page.waitForTimeout(600)
  await page.screenshot({ path: join(OUT, `${name}.png`) })
  console.log('shot', name)
}

// Home (with character injected, still public page)
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' })
await shot('01-home')

// Arena
await page.goto(`${BASE}/arena`, { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)
await shot('02-arena')

// Inventory modal
const invBtn = page.getByLabel('Inventory').first()
if (await invBtn.count()) {
  await invBtn.click()
  await page.waitForTimeout(800)
  await shot('03-inventory')
  // settings
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
}

const settingsBtn = page.getByLabel('Settings').first()
if (await settingsBtn.count()) {
  await settingsBtn.click()
  await page.waitForTimeout(800)
  await shot('04-settings')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
}

// Rankings
await page.goto(`${BASE}/rankings`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
await shot('05-rankings')

// Login
await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
await shot('06-login')

// Character creation
await page.goto(`${BASE}/create-character`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await shot('07-character-creation')

await browser.close()
console.log('done')
