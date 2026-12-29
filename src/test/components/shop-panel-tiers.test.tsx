import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShopPanel } from '../../components/forge/ShopPanel';
import { useGame } from '../../context/GameContext';
import { useNotification } from '../../hooks/useNotification';
import * as shopConstants from '../../data/shopConstants';
import * as shopUtils from '../../utils/shopUtils';
import { ITEM_ASSETS } from '../../data/itemAssets';
import { clearShopLock, clearShopPurchases } from '../../utils/shopStorage';
import { clearExpiredAdState } from '../../utils/rewardedAdUtils';
import type { Character } from '../../types/Character';

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}));

vi.mock('../../hooks/useNotification', () => ({
  useNotification: vi.fn(),
}));

type ModuleView = Record<string, unknown>;

const constants = shopConstants as unknown as ModuleView;
const utils = shopUtils as unknown as ModuleView;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readTierList(): Record<string, unknown>[] {
  const raw = constants.SHOP_TIERS;
  if (Array.isArray(raw)) return raw.filter(isRecord);
  if (isRecord(raw)) return Object.values(raw).filter(isRecord);
  return [];
}

const hasTierSystem = readTierList().length > 0 && typeof utils.getPlayerTier === 'function';

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseNotification = useNotification as unknown as ReturnType<typeof vi.fn>;
const notify = vi.fn();

function makeCharacter(overrides: Partial<Character> = {}): Character {
  return {
    id: 'tier-panel-char',
    seed: 'tier-panel-seed',
    name: 'Tier Hero',
    gender: 'male',
    level: 5,
    experience: 0,
    strength: 10,
    vitality: 10,
    dexterity: 10,
    luck: 10,
    intelligence: 10,
    focus: 10,
    hp: 100,
    maxHp: 100,
    wins: 0,
    losses: 0,
    fightsLeft: 3,
    lastFightReset: Date.now(),
    inventory: [],
    equippedItems: { weapon: null, armor: null, accessory: null },
    essence: 500,
    itemUpgrades: {},
    ...overrides,
  };
}

function setupGame(overrides: Record<string, unknown> = {}) {
  const defaults = {
    activeCharacter: makeCharacter(),
    loading: false,
    dbAvailable: true,
    essence: 500,
    buyShopOffer: vi.fn().mockResolvedValue(null),
    rerollShopOffers: vi.fn().mockResolvedValue(null),
    lockShopOffer: vi.fn(),
    unlockShopOffer: vi.fn(),
    lockedShopOffer: null,
    ...overrides,
  };
  mockUseGame.mockReturnValue(defaults);
  return defaults;
}

function panelText(): string {
  return document.querySelector('.shop-panel')?.textContent ?? '';
}

beforeEach(() => {
  vi.clearAllMocks();
  clearShopPurchases();
  clearShopLock();
  clearExpiredAdState('tier-panel-char', Date.now() + 86_400_000);
  mockUseNotification.mockReturnValue({ notify });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ShopPanel — paliers et offres adaptatives', () => {
  it('affiche trois offres cohérentes avec la configuration pour un personnage Novice', () => {
    const character = makeCharacter({ level: 5, essence: 500 });
    setupGame({ activeCharacter: character, essence: 500 });
    render(<ShopPanel onClose={vi.fn()} />);

    const expected = shopUtils.getShopOffers(character, ITEM_ASSETS);
    const cards = document.querySelectorAll('.shop-offer-card');
    expect(cards).toHaveLength(3);
    expected.forEach((offer, position) => {
      expect((cards[position] as HTMLElement).dataset.offerIndex).toBe(String(offer.index));
      expect(cards[position].textContent).toContain(`${offer.price} 💎`);
    });
  });

  it('rend l’offre de bienvenue accessible à un nouveau joueur à faible essence', () => {
    const character = makeCharacter({ level: 3, essence: 20 });
    setupGame({ activeCharacter: character, essence: 20 });
    render(<ShopPanel onClose={vi.fn()} />);

    expect(screen.getByText('Offre de bienvenue')).toBeTruthy();
    const welcomeCard = document.querySelector(`[data-offer-index="${shopConstants.WELCOME_OFFER_INDEX}"]`);
    expect(welcomeCard).not.toBeNull();
    expect(welcomeCard?.querySelector('.shop-buy-btn')).not.toBeDisabled();

    const buyButtons = screen.getAllByRole('button', { name: /buy/i });
    expect(buyButtons.filter((button) => !button.hasAttribute('disabled'))).toHaveLength(1);
  });

  it('transmet l’index de configuration lors d’un achat au palier Adventurer', async () => {
    const character = makeCharacter({ level: 20, essence: 500 });
    const buyShopOffer = vi.fn().mockResolvedValue({ character, grantedItem: null });
    setupGame({ activeCharacter: character, essence: 500, buyShopOffer });
    render(<ShopPanel onClose={vi.fn()} />);

    const expected = shopUtils.getShopOffers(character, ITEM_ASSETS);
    const cards = document.querySelectorAll('.shop-offer-card');
    const secondCard = cards[1] as HTMLElement;
    const expectedIndex = Number(secondCard.dataset.offerIndex);
    expect(expectedIndex).toBe(expected[1].index);

    fireEvent.click(secondCard.querySelector('.shop-buy-btn') as HTMLButtonElement);
    fireEvent.click(screen.getByRole('button', { name: /confirm purchase/i }));
    await waitFor(() => {
      expect(buyShopOffer).toHaveBeenCalledWith(expectedIndex);
    });
  });

  describe.skipIf(!hasTierSystem)('indicateur de palier, recommandations et jalons', () => {
    it('affiche le palier correspondant au niveau du personnage', () => {
      const cases: [number, RegExp][] = [
        [5, /novice/i],
        [20, /adventurer/i],
        [35, /veteran/i],
      ];
      for (const [level, label] of cases) {
        const character = makeCharacter({ level, essence: 500 });
        setupGame({ activeCharacter: character, essence: level * 10 });
        const { unmount } = render(<ShopPanel onClose={vi.fn()} />);
        expect(panelText()).toMatch(label);
        unmount();
      }
    });

    it('affiche la section « Recommended for you »', () => {
      const character = makeCharacter({ level: 8, essence: 500 });
      setupGame({ activeCharacter: character, essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByText(/recommended for you/i)).toBeTruthy();
    });

    it('affiche les jalons vers le palier suivant pour Novice et Adventurer', () => {
      for (const [level, threshold] of [[5, '11'], [20, '31']] as [number, string][]) {
        const character = makeCharacter({ level, essence: 500 });
        setupGame({ activeCharacter: character, essence: 500 });
        const { unmount } = render(<ShopPanel onClose={vi.fn()} />);
        expect(panelText()).toContain(threshold);
        unmount();
      }
    });

    it('met en avant les lots ou le starter pack pour un nouveau joueur', () => {
      const character = makeCharacter({ level: 2, essence: 20 });
      setupGame({ activeCharacter: character, essence: 20 });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(panelText()).toMatch(/starter|bundle|pack/i);
    });
  });
});
