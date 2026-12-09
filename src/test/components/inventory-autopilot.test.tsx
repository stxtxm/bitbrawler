import { ComponentProps } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InventoryPanel } from '../../components/arena/InventoryPanel';
import { ITEM_STAT_META } from '../../hooks/useInventory';
import { DEFAULT_AUTO_SALVAGE_RULES, type AutoSalvageRules } from '../../utils/inventoryFilter';
import type { InventoryAutopilotApi } from '../../hooks/useInventoryAutopilot';
import { getItemById } from '../../utils/equipmentUtils';

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(() => ({ activeCharacter: { level: 10 }, essence: 0 })),
}));
vi.mock('../../hooks/useNotification', () => ({
  useNotification: () => ({ notify: vi.fn(), dismiss: vi.fn(), clear: vi.fn() }),
}));
vi.mock('../../hooks/useSound', () => ({
  useSound: () => ({ play: vi.fn(), enabled: true, setEnabled: vi.fn() }),
}));

const baseProps: ComponentProps<typeof InventoryPanel> = {
  inventory: ['rusty_sword'],
  inventoryCapacity: 24,
  equippedItems: [],
  previewItem: null,
  previewSlotLabel: '',
  previewStats: [],
  totalBonusEntries: [],
  lootboxResult: null,
  lootboxRolling: false,
  canRollDailyLoot: false,
  inventoryFull: false,
  streak: 0,
  itemStatMeta: ITEM_STAT_META,
  isOfflineMode: false,
  onClose: vi.fn(),
  onEquip: vi.fn(),
  onUnequip: vi.fn(),
  onLootboxRoll: vi.fn(),
  onCloseLootboxResult: vi.fn(),
  onSelectItem: vi.fn(),
  onHoverItem: vi.fn(),
  previewItemId: null,
};

const enabledRules: AutoSalvageRules = {
  ...DEFAULT_AUTO_SALVAGE_RULES,
  enabled: true,
  actions: { ...DEFAULT_AUTO_SALVAGE_RULES.actions, common: 'salvage' },
  recentLevelWindow: 0,
};

const makeAutopilot = (): InventoryAutopilotApi => ({
  rules: enabledRules,
  lockedIds: [],
  setEnabled: vi.fn(),
  setRarityAction: vi.fn(),
  setProtectSets: vi.fn(),
  toggleLockedId: vi.fn(),
});

describe('InventoryPanel — autopilot d’inventaire', () => {
  it('n’affiche pas le panneau sans configuration', () => {
    render(<InventoryPanel {...baseProps} />);
    expect(screen.queryByTestId('autopilot-toggle')).not.toBeInTheDocument();
  });

  it('affiche un aperçu du lot et applique les ids en une seule action', async () => {
    const autopilot = makeAutopilot();
    const onApplyAutopilot = vi.fn().mockResolvedValue(null);
    render(
      <InventoryPanel
        {...baseProps}
        autopilot={autopilot}
        onApplyAutopilot={onApplyAutopilot}
        characterLevel={5}
      />,
    );

    fireEvent.click(screen.getByTestId('autopilot-toggle'));

    expect(screen.getByTestId('autopilot-preview')).toHaveTextContent('1 objet');
    expect(screen.getByTestId('autopilot-preview')).toHaveTextContent('+6 essence');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Appliquer l’autopilot' }));
    });
    expect(onApplyAutopilot).toHaveBeenCalledWith(['rusty_sword']);
  });

  it('change une règle de rareté et le verrou par item', () => {
    const autopilot = makeAutopilot();
    const sword = getItemById('rusty_sword');
    render(
      <InventoryPanel
        {...baseProps}
        autopilot={autopilot}
        previewItem={sword ?? null}
        previewItemId={sword?.id ?? null}
        onApplyAutopilot={vi.fn()}
        characterLevel={5}
      />,
    );

    fireEvent.click(screen.getByTestId('autopilot-toggle'));
    fireEvent.click(screen.getByRole('radio', { name: 'Autosalvage common : garder' }));
    expect(autopilot.setRarityAction).toHaveBeenCalledWith('common', 'keep');

    fireEvent.click(screen.getByRole('button', { name: 'Verrouiller Rusty Sword' }));
    expect(autopilot.toggleLockedId).toHaveBeenCalledWith('rusty_sword');
  });

  it('désactive l’application hors ligne', () => {
    render(
      <InventoryPanel
        {...baseProps}
        autopilot={makeAutopilot()}
        isOfflineMode
        onApplyAutopilot={vi.fn()}
        characterLevel={5}
      />,
    );

    fireEvent.click(screen.getByTestId('autopilot-toggle'));
    expect(screen.getByRole('button', { name: 'Appliquer l’autopilot' })).toBeDisabled();
  });
});
