import { useCallback, useState } from 'react';
import type { ItemRarity } from '../types/Item';
import type { AutoSalvageAction, AutoSalvageRules } from '../utils/inventoryFilter';
import {
  loadAutoSalvageState,
  saveAutoSalvageState,
  type AutoSalvageState,
} from '../utils/inventoryAutopilotStorage';

export interface InventoryAutopilotApi {
  rules: AutoSalvageRules;
  lockedIds: string[];
  setEnabled: (enabled: boolean) => void;
  setRarityAction: (rarity: ItemRarity, action: AutoSalvageAction) => void;
  setProtectSets: (protectSets: boolean) => void;
  toggleLockedId: (itemId: string) => void;
}

export const useInventoryAutopilot = (): InventoryAutopilotApi => {
  const [state, setState] = useState<AutoSalvageState>(loadAutoSalvageState);

  const commit = useCallback((next: AutoSalvageState) => {
    setState(saveAutoSalvageState(next));
  }, []);

  const setEnabled = useCallback((enabled: boolean) => {
    commit({ ...state, rules: { ...state.rules, enabled } });
  }, [commit, state]);

  const setRarityAction = useCallback((rarity: ItemRarity, action: AutoSalvageAction) => {
    commit({
      ...state,
      rules: { ...state.rules, actions: { ...state.rules.actions, [rarity]: action } },
    });
  }, [commit, state]);

  const setProtectSets = useCallback((protectSets: boolean) => {
    commit({ ...state, rules: { ...state.rules, protectSets } });
  }, [commit, state]);

  const toggleLockedId = useCallback((itemId: string) => {
    const lockedIds = state.lockedIds.includes(itemId)
      ? state.lockedIds.filter((id) => id !== itemId)
      : [...state.lockedIds, itemId];
    commit({ ...state, lockedIds });
  }, [commit, state]);

  return {
    rules: state.rules,
    lockedIds: state.lockedIds,
    setEnabled,
    setRarityAction,
    setProtectSets,
    toggleLockedId,
  };
};
