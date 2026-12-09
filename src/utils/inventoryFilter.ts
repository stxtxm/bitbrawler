import { ESSENCE_YIELD } from '../data/forgeConstants';
import { getSetForItem } from '../data/equipmentSets';
import type { ItemRarity, PixelItemAsset } from '../types/Item';

export type AutoSalvageAction = 'keep' | 'salvage';

export interface AutoSalvageRules {
  enabled: boolean;
  actions: Record<ItemRarity, AutoSalvageAction>;
  protectSets: boolean;
  recentLevelWindow: number;
}

export interface AutoSalvageContext {
  protectedIds?: string[];
  equippedIds?: string[];
  characterLevel?: number;
}

export interface AutoSalvagePlan {
  ids: string[];
  essence: number;
}

export const ITEM_RARITIES: ItemRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

export const DEFAULT_AUTO_SALVAGE_RULES: AutoSalvageRules = {
  enabled: false,
  actions: {
    common: 'salvage',
    uncommon: 'keep',
    rare: 'keep',
    epic: 'keep',
    legendary: 'keep',
  },
  protectSets: true,
  recentLevelWindow: 5,
};

const isAction = (value: unknown): value is AutoSalvageAction =>
  value === 'keep' || value === 'salvage';

export const normalizeAutoSalvageRules = (raw: unknown): AutoSalvageRules => {
  const value = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? raw as Record<string, unknown>
    : {};
  const rawActions = value.actions && typeof value.actions === 'object' && !Array.isArray(value.actions)
    ? value.actions as Record<string, unknown>
    : {};
  const actions = {} as Record<ItemRarity, AutoSalvageAction>;
  for (const rarity of ITEM_RARITIES) {
    actions[rarity] = isAction(rawActions[rarity]) ? rawActions[rarity] : 'keep';
  }
  const window = typeof value.recentLevelWindow === 'number' && Number.isFinite(value.recentLevelWindow)
    ? Math.floor(value.recentLevelWindow)
    : DEFAULT_AUTO_SALVAGE_RULES.recentLevelWindow;
  return {
    enabled: typeof value.enabled === 'boolean' ? value.enabled : DEFAULT_AUTO_SALVAGE_RULES.enabled,
    actions,
    protectSets: typeof value.protectSets === 'boolean'
      ? value.protectSets
      : DEFAULT_AUTO_SALVAGE_RULES.protectSets,
    recentLevelWindow: Math.min(20, Math.max(0, window)),
  };
};

export const shouldAutoSalvage = (
  item: PixelItemAsset,
  rules: AutoSalvageRules,
  protectedIds: string[] = [],
  context: AutoSalvageContext = {},
): boolean => {
  if (!rules.enabled) return false;
  if (protectedIds.includes(item.id)) return false;
  if (context.protectedIds?.includes(item.id)) return false;
  if (context.equippedIds?.includes(item.id)) return false;
  if (rules.protectSets && getSetForItem(item.id)) return false;
  if (
    context.characterLevel !== undefined &&
    item.requiredLevel > context.characterLevel - rules.recentLevelWindow
  ) {
    return false;
  }
  return rules.actions[item.rarity] === 'salvage';
};

export const planAutoSalvage = (
  inventory: string[],
  items: PixelItemAsset[],
  rules: AutoSalvageRules,
  context: AutoSalvageContext = {},
): AutoSalvagePlan => {
  if (!rules.enabled) return { ids: [], essence: 0 };

  const catalog = new Map(items.map((item) => [item.id, item]));
  const equippedCount = new Map<string, number>();
  for (const id of context.equippedIds ?? []) {
    equippedCount.set(id, (equippedCount.get(id) ?? 0) + 1);
  }

  const ids: string[] = [];
  let essence = 0;
  const seen = new Set<string>();
  for (const id of inventory) {
    const item = catalog.get(id);
    if (!item || seen.has(id)) continue;
    seen.add(id);
    const spareCount = inventory.filter((entry) => entry === id).length - (equippedCount.get(id) ?? 0);
    if (spareCount <= 0) continue;
    if (!shouldAutoSalvage(item, rules, context.protectedIds ?? [], { characterLevel: context.characterLevel })) {
      continue;
    }
    for (let i = 0; i < spareCount; i++) ids.push(id);
    essence += spareCount * ESSENCE_YIELD[item.rarity];
  }
  return { ids, essence };
};
