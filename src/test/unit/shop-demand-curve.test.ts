import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { resolveBlockedAtPrice } from '../../utils/qa-bot-helpers'
import { analyze, type RunRecord } from '../../../scripts/analyze-qa-stats'

interface DemandOffer {
  name: string
  price: number
  affordable?: boolean
  within_budget?: boolean
  attempted?: boolean
  purchased?: boolean
}

interface DemandRunOptions {
  run: string
  cohort: string
  budget: number
  price: number
  purchased?: boolean
  essenceBefore?: number
  affordable?: boolean
  attempted?: boolean
  purchasedFlag?: boolean
  blockedAt?: number | null
  legacyBlockedAt?: number | null
  withPurchasedIndex?: boolean
  secondPrice?: number
  purchasedSecond?: boolean
}

function demandRun(opts: DemandRunOptions): RunRecord {
  const offer: DemandOffer = {
    name: 'Offre',
    price: opts.price,
    affordable: opts.affordable ?? true,
    within_budget: true,
    attempted: opts.attempted ?? opts.purchased ?? false,
    purchased: opts.purchasedFlag ?? opts.purchased ?? false,
  }
  const offers: DemandOffer[] = opts.secondPrice === undefined
    ? [offer]
    : [offer, {
        name: 'Offre haute',
        price: opts.secondPrice,
        affordable: true,
        within_budget: true,
        attempted: opts.purchasedSecond ?? false,
        purchased: opts.purchasedSecond ?? false,
      }]
  return {
    date: '2026-10-26',
    run: opts.run,
    character: opts.cohort,
    character_type: 'persistent',
    cohort: { name: opts.cohort, essence_budget: opts.budget },
    initial_level: 15,
    final_stats: { level: 15, xp: 10, wins: 1, losses: 0 },
    fights: [{ result: 'victory', xp: 10, fight_duration_ms: 1000 }],
    errors: [],
    shop: {
      visited: true,
      essence_before: opts.essenceBefore ?? 100,
      purchased: opts.purchased === true || opts.purchasedSecond === true,
      cost: opts.purchasedSecond ? opts.secondPrice ?? null : opts.purchased ? opts.price : null,
      item_rarity: opts.purchased === true || opts.purchasedSecond === true ? 'RARE' : null,
    },
    shop_data: {
      offers,
      purchased_offer:
        opts.withPurchasedIndex === false
          ? null
          : opts.purchasedSecond === true
            ? 1
            : opts.purchased
              ? 0
              : null,
      essence_budget: opts.budget,
      budget_limited: opts.blockedAt != null,
      blocked_at_price: opts.blockedAt ?? null,
      budget_blocked_price: opts.legacyBlockedAt ?? null,
    },
  } as unknown as RunRecord
}

function cell(
  runs: RunRecord[],
  cohort: string,
  price: number,
): { runs: number; purchases: number; attempted_runs: number; affordable_runs: number; budget_limited_runs: number; purchase_rate: number | null } | undefined {
  return analyze(runs).shop.real?.cohorts
    .find(c => c.cohort === cohort)
    ?.price_points.find(p => p.price === price)
}

describe('Shop Demand Curve — blocked_at_price (#1324)', () => {
  it('retient l offre abordable la moins chere au-dessus du budget', () => {
    const offers = [
      { price: 30, affordable: true },
      { price: 50, affordable: true },
      { price: 58, affordable: true },
      { price: 88, affordable: true },
    ]
    expect(resolveBlockedAtPrice(offers, 40)).toBe(50)
    expect(resolveBlockedAtPrice(offers, 60)).toBe(88)
  })

  it('ignore les offres inabordables et celles deja dans le budget', () => {
    expect(resolveBlockedAtPrice([{ price: 30, affordable: false }, { price: 88, affordable: false }], 40)).toBeNull()
    expect(resolveBlockedAtPrice([{ price: 30, affordable: true }, { price: 50, affordable: true }], null)).toBeNull()
    expect(resolveBlockedAtPrice([], 40)).toBeNull()
  })

  it('cable blocked_at_price dans le harnais sans remplacer budget_blocked_price', () => {
    const source = readFileSync(join(process.cwd(), 'qa', 'qa-bot.mjs'), 'utf-8')
    expect(source).toContain('resolveBlockedAtPrice(')
    expect(source).toContain('shopResult.shop_data.blocked_at_price = blockedAtPrice')
    expect(source).toContain('shopResult.shop_data.budget_blocked_price = budgetBlockedPrice')
  })

  it('compte budget_limited_runs depuis blocked_at_price quand il est present', () => {
    const runs = Array.from({ length: 10 }, (_, i) =>
      demandRun({
        run: `b-${i}`,
        cohort: 'QA-FRESH',
        budget: 30,
        price: 50,
        purchased: false,
        affordable: false,
        blockedAt: 50,
      }),
    )
    expect(cell(runs, 'QA-FRESH', 50)?.budget_limited_runs).toBe(10)
  })
})

describe('Shop Demand Curve — signaux par offre (#1324)', () => {
  it('expose attempted_runs et compte les achats via le flag purchased', () => {
    const runs = Array.from({ length: 10 }, (_, i) =>
      demandRun({
        run: `a-${i}`,
        cohort: 'QA-MID',
        budget: 58,
        price: 58,
        purchased: i < 3,
        attempted: true,
        withPurchasedIndex: false,
      }),
    )
    const measured = cell(runs, 'QA-MID', 58)
    expect(measured?.purchases).toBe(3)
    expect(measured?.attempted_runs).toBe(10)
    expect(measured?.purchase_rate).toBe(0.3)
  })

  it('utilise le flag affordable de l offre plutot que la seule essence', () => {
    const runs = Array.from({ length: 10 }, (_, i) =>
      demandRun({
        run: `af-${i}`,
        cohort: 'QA-END',
        budget: 90,
        price: 88,
        purchased: false,
        affordable: false,
        essenceBefore: 100,
      }),
    )
    expect(cell(runs, 'QA-END', 88)?.affordable_runs).toBe(0)
  })
})

describe('Shop Demand Curve — garde-fou de verdict (#1324)', () => {
  it('remplace le verdict prix par un signal robinet quand la cellule est hors de portee', () => {
    const runs = Array.from({ length: 10 }, (_, i) =>
      demandRun({
        run: `f-${i}`,
        cohort: 'QA-FRESH',
        budget: 90,
        price: 88,
        purchased: false,
        affordable: false,
        essenceBefore: 100,
      }),
    )
    const suggestions = analyze(runs).suggestions
    expect(suggestions.some(s => s.includes('QA-FRESH @ 88💎'))).toBe(false)
    expect(suggestions.some(s => s.includes('faucet/essence supply issue'))).toBe(true)
  })

  it('ne rend aucun verdict prix quand la cellule n a jamais ete tentee', () => {
    const runs = Array.from({ length: 12 }, (_, i) =>
      demandRun({
        run: `nt-${i}`,
        cohort: 'QA-MID',
        budget: 50,
        price: 50,
        purchased: false,
        affordable: true,
        attempted: false,
      }),
    )
    const suggestions = analyze(runs).suggestions
    expect(suggestions.some(s => s.startsWith('Shop cell'))).toBe(false)
    expect(suggestions.some(s => s.includes('lowering this price point'))).toBe(false)
    expect(suggestions.some(s => s.includes('raising this price point'))).toBe(false)
  })

  it('conserve le verdict de baisse quand la cellule a ete tentee sans achat', () => {
    const runs = Array.from({ length: 12 }, (_, i) =>
      demandRun({
        run: `at-${i}`,
        cohort: 'QA-MID',
        budget: 50,
        price: 50,
        purchased: false,
        affordable: true,
        attempted: true,
      }),
    )
    const suggestions = analyze(runs).suggestions
    expect(suggestions.some(s => s.startsWith('Shop cell') && s.includes('lowering this price point'))).toBe(true)
  })

  it('conserve le message robinet quand la cellule est hors de portee', () => {
    const runs = Array.from({ length: 12 }, (_, i) =>
      demandRun({
        run: `af-${i}`,
        cohort: 'QA-FRESH',
        budget: 90,
        price: 88,
        purchased: false,
        affordable: false,
        attempted: false,
        essenceBefore: 20,
      }),
    )
    const suggestions = analyze(runs).suggestions
    expect(suggestions.some(s => s.includes('is not affordable in QA-FRESH') && s.includes('faucet/essence supply issue'))).toBe(true)
  })

  it('ne suggestionne pas une hausse aggreguee quand la cellule d entree a n < 10', () => {
    const runs = Array.from({ length: 10 }, (_, i) =>
      demandRun({
        run: `m-${i}`,
        cohort: 'QA-MID',
        budget: 58,
        price: 58,
        purchased: true,
      }),
    )
    const suggestions = analyze(runs).suggestions
    expect(suggestions.some(s => s.includes('Consider raising SHOP_OFFERS prices'))).toBe(false)
  })

  it('conserve la hausse aggreguee quand la cellule d entree est suffisamment echantillonnee', () => {
    const runs = [
      ...Array.from({ length: 10 }, (_, i) =>
        demandRun({
          run: `m-${i}`,
          cohort: 'QA-MID',
          budget: 90,
          price: 30,
          purchased: true,
        }),
      ),
      ...Array.from({ length: 2 }, (_, i) =>
        demandRun({
          run: `e-${i}`,
          cohort: 'QA-END',
          budget: 90,
          price: 30,
          purchased: false,
          secondPrice: 88,
          purchasedSecond: true,
        }),
      ),
    ]
    const suggestions = analyze(runs).suggestions
    expect(suggestions.some(s => s.includes('Consider raising SHOP_OFFERS prices'))).toBe(true)
  })
})
