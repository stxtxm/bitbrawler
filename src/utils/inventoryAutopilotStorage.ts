import {
  DEFAULT_AUTO_SALVAGE_RULES,
  normalizeAutoSalvageRules,
  type AutoSalvageRules,
} from './inventoryFilter';

export const AUTO_SALVAGE_STORAGE_KEY = 'bitbrawler_inventory_autopilot_v1';

export interface AutoSalvageState {
  rules: AutoSalvageRules;
  lockedIds: string[];
}

export const loadAutoSalvageState = (): AutoSalvageState => {
  try {
    const raw = localStorage.getItem(AUTO_SALVAGE_STORAGE_KEY);
    if (!raw) return { rules: DEFAULT_AUTO_SALVAGE_RULES, lockedIds: [] };
    const parsed: unknown = JSON.parse(raw);
    const value = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
    const lockedIds = Array.isArray(value.lockedIds)
      ? [...new Set(value.lockedIds.filter((id): id is string => typeof id === 'string'))]
      : [];
    return { rules: normalizeAutoSalvageRules(value.rules), lockedIds };
  } catch {
    return { rules: DEFAULT_AUTO_SALVAGE_RULES, lockedIds: [] };
  }
};

export const saveAutoSalvageState = (state: AutoSalvageState): AutoSalvageState => {
  const normalized: AutoSalvageState = {
    rules: normalizeAutoSalvageRules(state.rules),
    lockedIds: [...new Set(state.lockedIds.filter((id) => typeof id === 'string'))],
  };
  try {
    localStorage.setItem(AUTO_SALVAGE_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    return normalized;
  }
  return normalized;
};
