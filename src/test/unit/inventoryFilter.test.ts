import { describe, expect, it } from 'vitest';
import type { ItemRarity, PixelItemAsset } from '../../types/Item';
import {
  DEFAULT_AUTO_SALVAGE_RULES,
  planAutoSalvage,
  shouldAutoSalvage,
  type AutoSalvageAction,
  type AutoSalvageRules,
} from '../../utils/inventoryFilter';

const makeItem = (id: string, rarity: ItemRarity, requiredLevel = 1): PixelItemAsset => ({
  id,
  name: id,
  slot: 'weapon',
  rarity,
  stats: { strength: 1 },
  pixels: [[1]],
  requiredLevel,
});

const enabledRules = (
  patch: Omit<Partial<AutoSalvageRules>, 'actions'> & {
    actions?: Partial<Record<ItemRarity, AutoSalvageAction>>;
  } = {},
): AutoSalvageRules => ({
  ...DEFAULT_AUTO_SALVAGE_RULES,
  ...patch,
  enabled: true,
  actions: { ...DEFAULT_AUTO_SALVAGE_RULES.actions, ...patch.actions },
});

describe('shouldAutoSalvage', () => {
  it('ne salvage jamais rien avec les règles par défaut (désactivées)', () => {
    expect(shouldAutoSalvage(makeItem('rusty_sword', 'common'), DEFAULT_AUTO_SALVAGE_RULES, [])).toBe(false);
  });

  it('salvage uniquement les raretés marquées SALVAGE', () => {
    const rules = enabledRules({ actions: { common: 'salvage' } });
    expect(shouldAutoSalvage(makeItem('a', 'common'), rules, [])).toBe(true);
    expect(shouldAutoSalvage(makeItem('b', 'uncommon'), rules, [])).toBe(false);
    expect(shouldAutoSalvage(makeItem('c', 'legendary'), rules, [])).toBe(false);
  });

  it('le verrou par item est prioritaire sur la règle de rareté', () => {
    const rules = enabledRules({ actions: { common: 'salvage' } });
    expect(shouldAutoSalvage(makeItem('a', 'common'), rules, ['a'])).toBe(false);
    expect(shouldAutoSalvage(makeItem('a', 'common'), rules, ['other'])).toBe(true);
  });

  it('protège un item équipé même si sa rareté est salvager', () => {
    const rules = enabledRules({ actions: { common: 'salvage' } });
    expect(shouldAutoSalvage(makeItem('a', 'common'), rules, [], { equippedIds: ['a'] })).toBe(false);
  });

  it('protège les pièces de set quand protectSets est activé', () => {
    const rules = enabledRules({ actions: { common: 'salvage' }, protectSets: true });
    expect(shouldAutoSalvage(makeItem('flame_dagger', 'common'), rules, [])).toBe(false);
    const withoutSets = enabledRules({ actions: { common: 'salvage' }, protectSets: false });
    expect(shouldAutoSalvage(makeItem('flame_dagger', 'common'), withoutSets, [])).toBe(true);
  });

  it('protège un item dont le niveau requis est récent par rapport au personnage', () => {
    const rules = enabledRules({ actions: { common: 'salvage' }, recentLevelWindow: 5 });
    expect(shouldAutoSalvage(makeItem('a', 'common', 19), rules, [], { characterLevel: 20 })).toBe(false);
    expect(shouldAutoSalvage(makeItem('b', 'common', 10), rules, [], { characterLevel: 20 })).toBe(true);
  });
});

describe('planAutoSalvage', () => {
  const items = [
    makeItem('common_a', 'common'),
    makeItem('common_b', 'common'),
    makeItem('rare_a', 'rare'),
  ];

  it('renvoie les ids à salvager et l’essence attendue', () => {
    const rules = enabledRules({ actions: { common: 'salvage' } });
    expect(planAutoSalvage(['common_a', 'rare_a', 'common_b'], items, rules)).toEqual({
      ids: ['common_a', 'common_b'],
      essence: 12,
    });
  });

  it('ne planifie rien quand les règles sont désactivées', () => {
    expect(planAutoSalvage(['common_a'], items, DEFAULT_AUTO_SALVAGE_RULES).ids).toEqual([]);
    expect(planAutoSalvage(['common_a'], items, DEFAULT_AUTO_SALVAGE_RULES).essence).toBe(0);
  });

  it('traite les doublons mais laisse la copie équipée intacte', () => {
    const rules = enabledRules({ actions: { common: 'salvage' } });
    const plan = planAutoSalvage(['common_a', 'common_a', 'common_b'], items, rules, {
      equippedIds: ['common_a'],
    });
    expect(plan.ids).toEqual(['common_a', 'common_b']);
    expect(plan.essence).toBe(12);
  });

  it('ignore les verrous, les ids inconnus et ne dépasse pas le stock réel', () => {
    const rules = enabledRules({ actions: { common: 'salvage' } });
    const plan = planAutoSalvage(['common_a', 'unknown', 'common_a'], items, rules, {
      protectedIds: ['common_a'],
      equippedIds: ['common_a', 'common_a', 'common_a'],
    });
    expect(plan).toEqual({ ids: [], essence: 0 });
  });
});
