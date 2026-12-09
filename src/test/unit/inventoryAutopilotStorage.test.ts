import { beforeEach, describe, expect, it } from 'vitest';
import {
  AUTO_SALVAGE_STORAGE_KEY,
  loadAutoSalvageState,
  saveAutoSalvageState,
} from '../../utils/inventoryAutopilotStorage';

describe('inventoryAutopilotStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('utilise une clé versionnée et désactive l’autopilot par défaut', () => {
    expect(AUTO_SALVAGE_STORAGE_KEY).toContain('_v1');
    const state = loadAutoSalvageState();
    expect(state.rules.enabled).toBe(false);
    expect(state.lockedIds).toEqual([]);
  });

  it('persiste les règles et les verrous par item', () => {
    const saved = saveAutoSalvageState({
      rules: {
        enabled: true,
        actions: {
          common: 'salvage',
          uncommon: 'keep',
          rare: 'keep',
          epic: 'keep',
          legendary: 'keep',
        },
        protectSets: true,
        recentLevelWindow: 7,
      },
      lockedIds: ['flame_dagger', 'flame_dagger'],
    });

    expect(JSON.parse(localStorage.getItem(AUTO_SALVAGE_STORAGE_KEY) as string)).toEqual({
      rules: saved.rules,
      lockedIds: ['flame_dagger'],
    });
    expect(loadAutoSalvageState()).toEqual(saved);
  });

  it('rejette un stockage corrompu sans jamais activer la destruction', () => {
    localStorage.setItem(AUTO_SALVAGE_STORAGE_KEY, '{invalid json');
    expect(loadAutoSalvageState().rules.enabled).toBe(false);

    localStorage.setItem(AUTO_SALVAGE_STORAGE_KEY, JSON.stringify({
      rules: { enabled: true, actions: { common: 'destroy' }, protectSets: 'yes', recentLevelWindow: -3 },
      lockedIds: 'not-an-array',
    }));
    const state = loadAutoSalvageState();
    expect(state.rules.enabled).toBe(true);
    expect(state.rules.actions.common).toBe('keep');
    expect(state.rules.protectSets).toBe(true);
    expect(state.rules.recentLevelWindow).toBe(0);
    expect(state.lockedIds).toEqual([]);
  });
});
