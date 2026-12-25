import { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InventoryPanel } from '../../components/arena/InventoryPanel';
import { ITEM_STAT_META } from '../../hooks/useInventory';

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
  inventory: [],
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

const dualXp = {
  activeXp: 120,
  passiveXp: 30,
  passiveRatio: 0.25,
  passiveCapped: false,
  winStreak: 3,
  comboStacks: 2,
  synergyMultiplier: 1.3,
  harmonyElement: null,
};

describe('InventoryPanel — lecture Dual XP (issue #1928)', () => {
  it('n’affiche pas de lecture Dual XP quand la session n’est pas fournie', () => {
    render(<InventoryPanel {...baseProps} />);
    expect(screen.queryByTestId('inventory-dual-xp')).not.toBeInTheDocument();
  });

  it('affiche les réservoirs actif/passif, la synergie et la série dans l’équipement', () => {
    render(<InventoryPanel {...baseProps} dualXp={dualXp} />);
    const readout = screen.getByTestId('inventory-dual-xp');
    expect(readout).toHaveTextContent('ACTIF 120');
    expect(readout).toHaveTextContent('PASSIF 30');
    expect(readout).toHaveTextContent('SÉRIE 3');
    expect(readout).toHaveTextContent('SYN ×1.30');
  });

  it('masque la lecture quand aucune XP n’a encore été gagnée', () => {
    render(<InventoryPanel {...baseProps} dualXp={{ ...dualXp, activeXp: 0, passiveXp: 0 }} />);
    expect(screen.queryByTestId('inventory-dual-xp')).not.toBeInTheDocument();
  });

  it('signale le plafond passif dans l’équipement', () => {
    render(
      <InventoryPanel
        {...baseProps}
        dualXp={{ ...dualXp, passiveCapped: true, passiveRatio: 2 }}
      />,
    );
    expect(screen.getByTestId('inventory-dual-xp')).toHaveAttribute('data-capped', 'true');
  });
});
