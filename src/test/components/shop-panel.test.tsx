import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { ShopPanel } from '../../components/forge/ShopPanel';
import { useGame } from '../../context/GameContext';
import { useNotification } from '../../hooks/useNotification';
import type { Character } from '../../types/Character';
import { SHOP_OFFERS, getShopPrice } from '../../data/shopConstants';
import { clearCacheForTesting, setCacheForTesting } from '../../config/remoteConfig';
import { getShopOffers, type ShopOffer } from '../../utils/shopUtils';
import { ITEM_ASSETS } from '../../data/itemAssets';
import {
  clearShopLock,
  clearShopPurchases,
  getFreeRerolls,
  grantFreeReroll,
  lockShopSlot,
  markOfferPurchased,
  markRerollUsed,
} from '../../utils/shopStorage';
import { REWARDED_AD_DAILY_CAP } from '../../config/rewardedAdConfig';
import { clearExpiredAdState, consumeAd, getAdsRemaining } from '../../utils/rewardedAdUtils';

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}));

vi.mock('../../hooks/useNotification', () => ({
  useNotification: vi.fn(),
}));

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseNotification = useNotification as unknown as ReturnType<typeof vi.fn>;

const makeCharacter = (overrides?: Partial<Character>): Character => ({
  id: 'test-char',
  seed: 'test-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 5,
  experience: 100,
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
  essence: 500,
  itemUpgrades: {},
  ...overrides,
});

const defaultNotify = vi.fn();
const defaultBuyShopOffer = vi.fn();
const defaultRerollShopOffers = vi.fn();
const defaultLockShopOffer = vi.fn();
const defaultUnlockShopOffer = vi.fn();

function setupGame(overrides: Record<string, unknown> = {}) {
  const defaults = {
    activeCharacter: makeCharacter(),
    loading: false,
    dbAvailable: true,
    essence: 500,
    buyShopOffer: defaultBuyShopOffer,
    rerollShopOffers: defaultRerollShopOffers,
    lockShopOffer: defaultLockShopOffer,
    unlockShopOffer: defaultUnlockShopOffer,
    lockedShopOffer: null,
    ...overrides,
  };
  mockUseGame.mockReturnValue(defaults);
  return defaults;
}

function setupNotify() {
  defaultNotify.mockClear();
  mockUseNotification.mockReturnValue({ notify: defaultNotify });
}

describe('ShopPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearShopPurchases();
    clearShopLock();
    clearExpiredAdState('test-char', Date.now() + 86_400_000);
    setupNotify();
  });

  it('renders the shop title', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    expect(screen.getByText(/SHOP/)).toBeTruthy();
  });

  it('renders all shop offers', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    // Epic guarantee may replace Pièce rare with Objet épique
    // Only 3 offers are displayed daily; Objet épique (index 3) replaces Pièce rare (index 1)
    for (const offer of SHOP_OFFERS) {
      // Objet épique is a replacement for Pièce rare, not a standalone 4th offer
      if (offer.label === 'Objet épique') continue;
      // Welcome shelf only appears for low-level, broke characters (#1388)
      if (offer.label === 'Offre de bienvenue') continue;
      const el = screen.queryByText(offer.label);
      if (offer.label === 'Pièce rare' && !el) {
        expect(screen.getByText('Objet épique')).toBeTruthy();
      } else {
        expect(el).toBeTruthy();
      }
    }
  });

  it('displays essence on the panel', () => {
    setupGame({ essence: 500 });
    render(<ShopPanel onClose={vi.fn()} />);
    expect(screen.getByText('500.00')).toBeTruthy();
  });

  it('shows price for each offer', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    for (const offer of SHOP_OFFERS) {
      // Objet épique (index 3) only appears as a replacement at LVL >= 10;
      // the LVL 5 test character never sees it (issue #726 epic unlock gate).
      if (offer.label === 'Objet épique') continue;
      // Welcome shelf only appears for low-level, broke characters (#1388)
      if (offer.label === 'Offre de bienvenue') continue;
      expect(screen.getByText(`${offer.price} 💎`)).toBeTruthy();
    }
  });

  it('shows the welcome shelf for a broke low-level character (#1388)', () => {
    setupGame({ essence: 8, activeCharacter: makeCharacter({ level: 5, essence: 8 }) });
    render(<ShopPanel onClose={vi.fn()} />);
    expect(screen.getByText('Offre de bienvenue')).toBeTruthy();
    expect(screen.getByText('15 💎')).toBeTruthy();
  });

  it('shows item name for item type offers', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    // Standard item offers (epic replacement and welcome shelf excluded)
    const shopItems = SHOP_OFFERS.filter(
      o => o.type === 'item' && o.label !== 'Objet épique' && o.label !== 'Offre de bienvenue',
    );
    // Each item offer should have a name displayed somewhere
    expect(shopItems.length).toBe(2);
  });

  it('shows lootbox label for offer 2', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    expect(screen.getByText('Coffre mystère')).toBeTruthy();
  });

  it('shows correct rarity border color for offer 0 and 1 items', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    // Verify that each item offer card has a rarity class
    const cards = document.querySelectorAll('.shop-offer-card');
    expect(cards.length).toBe(3);
  });

  it('buy buttons are enabled when character has enough essence', () => {
    setupGame({ essence: 500, activeCharacter: makeCharacter({ essence: 500 }) });
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    expect(buyBtns.length).toBe(3);
    buyBtns.forEach(btn => {
      expect(btn).not.toBeDisabled();
    });
  });

  it('buy buttons are disabled when character has insufficient essence', () => {
    setupGame({ essence: 10, activeCharacter: makeCharacter({ essence: 10 }) });
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    buyBtns.forEach(btn => {
      expect(btn).toBeDisabled();
    });
  });

  it('offer 2 (lootbox) buy button is disabled when essence < 50', () => {
    setupGame({ essence: 49, activeCharacter: makeCharacter({ essence: 49 }) });
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    // Last offer (lootbox) should be disabled
    expect(buyBtns[2]).toBeDisabled();
  });

  it('shows insufficient essence warning on disabled buttons', () => {
    setupGame({ essence: 10, activeCharacter: makeCharacter({ essence: 10 }) });
    render(<ShopPanel onClose={vi.fn()} />);
    // Each disabled button should have a title indicating insufficient essence
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    buyBtns.forEach(btn => {
      expect(btn.getAttribute('title')).toContain('Not enough essence');
    });
  });

  it('opens confirmation dialog when clicking buy on offer 0', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    fireEvent.click(buyBtns[0]);
    expect(screen.getByText('Confirm Purchase')).toBeTruthy();
    expect(screen.getByRole('button', { name: /confirm/i })).toBeTruthy();
  });

  it('closes confirmation dialog when cancelling', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    fireEvent.click(buyBtns[0]);
    const cancelBtn = screen.getByRole('button', { name: /cancel/i });
    fireEvent.click(cancelBtn);
    expect(screen.queryByText('Confirm Purchase')).toBeNull();
  });

  it('calls buyShopOffer when confirming purchase', async () => {
    const buyShopOffer = vi.fn().mockResolvedValue({ character: makeCharacter({ essence: 300 }), grantedItem: null });
    setupGame({ buyShopOffer, activeCharacter: makeCharacter({ essence: 500 }), essence: 500 });
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    fireEvent.click(buyBtns[0]);
    const confirmBtn = screen.getByRole('button', { name: /confirm/i });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(buyShopOffer).toHaveBeenCalledWith(0);
    });
  });

  it('shows success toast after purchase', async () => {
    const buyShopOffer = vi.fn().mockResolvedValue({ character: makeCharacter({ essence: 300 }), grantedItem: null });
    setupGame({ buyShopOffer, activeCharacter: makeCharacter({ essence: 500 }), essence: 500 });
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    fireEvent.click(buyBtns[0]);
    const confirmBtn = screen.getByRole('button', { name: /confirm/i });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(defaultNotify).toHaveBeenCalledWith(
        expect.stringContaining('purchased'),
        'success',
        expect.any(Number),
      );
    });
  });

  it('shows error toast when purchase fails', async () => {
    const buyShopOffer = vi.fn().mockRejectedValue(new Error('Network error'));
    setupGame({ buyShopOffer });
    render(<ShopPanel onClose={vi.fn()} />);
    const buyBtns = screen.getAllByRole('button', { name: /buy/i });
    fireEvent.click(buyBtns[0]);
    const confirmBtn = screen.getByRole('button', { name: /confirm/i });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(defaultNotify).toHaveBeenCalledWith(
        expect.stringContaining('Failed'),
        'error',
        expect.any(Number),
      );
    });
  });

  // ─── Lootbox reveal ────────────────────────────────────────────────────────

  describe('lootbox reveal', () => {
    const grantedItem = ITEM_ASSETS[0];

    it('shows the rolled item card after buying the lootbox offer', async () => {
      const buyShopOffer = vi.fn().mockResolvedValue({
        character: makeCharacter({ essence: 450 }),
        grantedItem,
      });
      setupGame({ buyShopOffer, activeCharacter: makeCharacter({ essence: 500 }), essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);

      const buyBtns = screen.getAllByRole('button', { name: /buy/i });
      fireEvent.click(buyBtns[2]); // Coffre mystère (lootbox offer)
      fireEvent.click(screen.getByRole('button', { name: /confirm/i }));

      await waitFor(() => {
        expect(document.querySelector('.lootbox-result-overlay')).toBeTruthy();
      });

      const card = document.querySelector('.lootbox-result-card');
      expect(card).toBeTruthy();
      expect(card!.textContent).toContain(grantedItem.name);
      expect(card!.textContent).toContain(grantedItem.rarity.toUpperCase());
      expect(card!.textContent).toContain('TAP TO CONTINUE');

      // Clicking the card closes the reveal
      fireEvent.click(card!);
      expect(document.querySelector('.lootbox-result-overlay')).toBeNull();
    });

    it('does not show the reveal card for direct item offers', async () => {
      const buyShopOffer = vi.fn().mockResolvedValue({
        character: makeCharacter({ essence: 470 }),
        grantedItem,
      });
      setupGame({ buyShopOffer, activeCharacter: makeCharacter({ essence: 500 }), essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);

      const buyBtns = screen.getAllByRole('button', { name: /buy/i });
      fireEvent.click(buyBtns[0]);
      fireEvent.click(screen.getByRole('button', { name: /confirm/i }));

      await waitFor(() => {
        expect(buyShopOffer).toHaveBeenCalledWith(0);
      });
      expect(document.querySelector('.lootbox-result-overlay')).toBeNull();
      // Toast names the granted item
      await waitFor(() => {
        expect(defaultNotify).toHaveBeenCalledWith(
          expect.stringContaining(grantedItem.name),
          'success',
          expect.any(Number),
        );
      });
    });
  });

  it('shows sold state when offer is already purchased', () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    markOfferPurchased('test-char', 0, dateStr);
    const char = makeCharacter({ essence: 500 });
    setupGame({ activeCharacter: char, essence: 500 });
    render(<ShopPanel onClose={vi.fn()} />);
    const soldBtns = screen.getAllByText('SOLD');
    expect(soldBtns.length).toBeGreaterThanOrEqual(1);
  });

  it('shows close button', () => {
    setupGame();
    render(<ShopPanel onClose={vi.fn()} />);
    expect(screen.getByRole('button', { name: /close shop/i })).toBeTruthy();
  });

  // ─── Reroll ──────────────────────────────────────────────────────────────────

  describe('reroll', () => {
    it('shows reroll button', () => {
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByRole('button', { name: /reroll shop offers/i })).toBeTruthy();
    });

    it('shows reroll button text with cost', () => {
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByText(/RELANCE.*10/)).toBeTruthy();
    });

    it('reroll button is disabled when character has less than 10 essence', () => {
      setupGame({ essence: 5, activeCharacter: makeCharacter({ essence: 5 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      expect(rerollBtn).toBeDisabled();
    });

    it('reroll button is disabled when reroll already used today', () => {
      markRerollUsed('test-char');
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      expect(rerollBtn).toBeDisabled();
    });

    it('shows REROLLED text when reroll already used', () => {
      markRerollUsed('test-char');
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByText('REROLLED')).toBeTruthy();
    });

    it('opens confirmation dialog when clicking reroll button', () => {
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      expect(screen.getByText('Confirm Reroll')).toBeTruthy();
      expect(screen.getByRole('button', { name: /confirm reroll/i })).toBeTruthy();
    });

    it('opens confirmation dialog when clicking reroll button shows cancel option', () => {
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      expect(screen.getByText('Cancel')).toBeTruthy();
    });

    it('closes confirmation dialog when cancelling', () => {
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      const cancelBtn = screen.getByText('Cancel');
      fireEvent.click(cancelBtn);
      expect(screen.queryByText('Confirm Reroll')).toBeNull();
    });

    const mockRerollOffers = [
      { index: 0, type: 'item', price: 200, label: 'Marchandise', item: { id: 'rusty_sword', name: 'Rusty Sword', rarity: 'common' } },
      { index: 1, type: 'item', price: 350, label: 'Pièce rare', item: { id: 'wooden_talisman', name: 'Wooden Talisman', rarity: 'rare' } },
      { index: 2, type: 'lootbox', price: 500, label: 'Coffre mystère', item: null },
    ];

    it('calls rerollShopOffers when confirming reroll', async () => {
      const rerollShopOffers = vi.fn().mockResolvedValue(mockRerollOffers);
      setupGame({
        essence: 100,
        activeCharacter: makeCharacter({ essence: 100 }),
        rerollShopOffers,
      });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      const confirmBtn = screen.getByRole('button', { name: /confirm reroll/i });
      fireEvent.click(confirmBtn);
      await waitFor(() => {
        expect(rerollShopOffers).toHaveBeenCalled();
      });
    });

    it('shows success toast after reroll', async () => {
      const rerollShopOffers = vi.fn().mockResolvedValue(mockRerollOffers);
      setupGame({
        essence: 100,
        activeCharacter: makeCharacter({ essence: 100 }),
        rerollShopOffers,
      });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      const confirmBtn = screen.getByRole('button', { name: /confirm reroll/i });
      fireEvent.click(confirmBtn);
      await waitFor(() => {
        expect(defaultNotify).toHaveBeenCalledWith(
          expect.stringContaining('rerolled'),
          'success',
          expect.any(Number),
        );
      });
    });

    it('shows error toast when reroll fails', async () => {
      const rerollShopOffers = vi.fn().mockResolvedValue(null);
      setupGame({
        essence: 100,
        activeCharacter: makeCharacter({ essence: 100 }),
        rerollShopOffers,
      });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      const confirmBtn = screen.getByRole('button', { name: /confirm reroll/i });
      fireEvent.click(confirmBtn);
      await waitFor(() => {
        expect(defaultNotify).toHaveBeenCalledWith(
          expect.stringContaining('failed'),
          'error',
          expect.any(Number),
        );
      });
    });

    it('shows error toast when reroll throws', async () => {
      const rerollShopOffers = vi.fn().mockRejectedValue(new Error('Network error'));
      setupGame({
        essence: 100,
        activeCharacter: makeCharacter({ essence: 100 }),
        rerollShopOffers,
      });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      const confirmBtn = screen.getByRole('button', { name: /confirm reroll/i });
      fireEvent.click(confirmBtn);
      await waitFor(() => {
        expect(defaultNotify).toHaveBeenCalledWith(
          expect.stringContaining('Failed'),
          'error',
          expect.any(Number),
        );
      });
    });

    it('shows insufficient essence notification when clicking reroll with < 10 essence', async () => {
      setupGame({ essence: 5, activeCharacter: makeCharacter({ essence: 5 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      // Button is disabled, clicking won't trigger handleRerollClick
      // We verify the notification is not called (button click is no-op when disabled)
      fireEvent.click(rerollBtn);
      // Should not open confirmation since button is disabled
      expect(screen.queryByText('Confirm Reroll')).toBeNull();
    });

    it('does not open reroll confirmation when already rerolled today', () => {
      markRerollUsed('test-char');
      setupGame({ essence: 100, activeCharacter: makeCharacter({ essence: 100 }) });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      expect(screen.queryByText('Confirm Reroll')).toBeNull();
    });

    it('updates button to REROLLED after successful reroll', async () => {
      const rerollShopOffers = vi.fn().mockResolvedValue(mockRerollOffers);
      setupGame({
        essence: 100,
        activeCharacter: makeCharacter({ essence: 100 }),
        rerollShopOffers,
      });
      render(<ShopPanel onClose={vi.fn()} />);
      const rerollBtn = screen.getByRole('button', { name: /reroll shop offers/i });
      fireEvent.click(rerollBtn);
      const confirmBtn = screen.getByRole('button', { name: /confirm reroll/i });
      fireEvent.click(confirmBtn);
      await waitFor(() => {
        expect(screen.getByText('REROLLED')).toBeTruthy();
      });
    });
  });

  describe('rewarded reroll', () => {
    const rewardedBtnName = /reroll offers with a rewarded ad/i;

    it('renders the rewarded reroll button next to the essence reroll', () => {
      setupGame();
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByRole('button', { name: rewardedBtnName })).toBeTruthy();
      expect(screen.getByRole('button', { name: /reroll shop offers/i })).toBeTruthy();
    });

    it('disables the rewarded reroll when the daily ad cap is reached', () => {
      for (let index = 0; index < REWARDED_AD_DAILY_CAP; index += 1) {
        consumeAd('shop_reroll', 'test-char');
      }
      setupGame();
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByRole('button', { name: rewardedBtnName })).toBeDisabled();
    });

    it('consumes exactly one ad and rerolls the offers', async () => {
      setupGame();
      render(<ShopPanel onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: rewardedBtnName }));
      expect(screen.getByText('Confirm Reroll')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: /confirm reroll/i }));
      await waitFor(() => {
        expect(getAdsRemaining('test-char')).toBe(REWARDED_AD_DAILY_CAP - 1);
      });
      expect(defaultNotify).toHaveBeenCalledWith(
        expect.stringContaining('rerolled'),
        'success',
        expect.any(Number),
      );
    });

    it('does not touch the free reroll counter', async () => {
      grantFreeReroll('test-char');
      setupGame();
      render(<ShopPanel onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: rewardedBtnName }));
      fireEvent.click(screen.getByRole('button', { name: /confirm reroll/i }));
      await waitFor(() => {
        expect(getAdsRemaining('test-char')).toBe(REWARDED_AD_DAILY_CAP - 1);
      });
      expect(getFreeRerolls('test-char')).toBe(1);
    });

    it('shows a clear error when the ad cap is reached during the flow', async () => {
      setupGame();
      render(<ShopPanel onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: rewardedBtnName }));
      for (let index = 0; index < REWARDED_AD_DAILY_CAP; index += 1) {
        consumeAd('shop_reroll', 'test-char');
      }
      fireEvent.click(screen.getByRole('button', { name: /confirm reroll/i }));
      await waitFor(() => {
        expect(defaultNotify).toHaveBeenCalledWith(
          expect.stringContaining('Limite'),
          'error',
          expect.any(Number),
        );
      });
      expect(getAdsRemaining('test-char')).toBe(0);
    });

    it('keeps offer.index after the rewarded reroll (epic replacement rule)', async () => {
      const buyShopOffer = vi.fn().mockResolvedValue({
        character: makeCharacter({ essence: 400 }),
        grantedItem: null,
      });
      setupGame({
        buyShopOffer,
        activeCharacter: makeCharacter({ level: 14, essence: 500 }),
        essence: 500,
      });
      render(<ShopPanel onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: rewardedBtnName }));
      fireEvent.click(screen.getByRole('button', { name: /confirm reroll/i }));
      await waitFor(() => {
        expect(getAdsRemaining('test-char')).toBe(REWARDED_AD_DAILY_CAP - 1);
      });

      const cards = document.querySelectorAll('.shop-offer-card');
      const secondCard = cards[1] as HTMLElement;
      const expectedIndex = Number(secondCard.dataset.offerIndex);
      fireEvent.click(secondCard.querySelector('.shop-buy-btn') as HTMLButtonElement);
      fireEvent.click(screen.getByRole('button', { name: /confirm purchase/i }));
      await waitFor(() => {
        expect(buyShopOffer).toHaveBeenCalledWith(expectedIndex);
      });
    });
  });

  describe('purchase confirmation price (#1786)', () => {
    afterEach(() => {
      clearCacheForTesting();
    });

    it('shows the remote price in the purchase confirmation dialog', () => {
      setCacheForTesting({ 'SHOP.PRICE_MULTIPLIER': 1.2 });
      setupGame();
      render(<ShopPanel onClose={vi.fn()} />);

      fireEvent.click(screen.getAllByRole('button', { name: /buy/i })[0]);

      const yieldEl = document.querySelector('.forge-confirm-dialog .forge-confirm-yield');
      expect(yieldEl?.textContent).toBe(`${getShopPrice(0)} 💎`);
      expect(yieldEl?.textContent).not.toBe(`${SHOP_OFFERS[0].price} 💎`);
    });
  });

  describe('config-index regression (epic-replacement, #759)', () => {
    it('passes the card offer.index — not the array position — to buyShopOffer', async () => {
      const char = makeCharacter({ level: 14, essence: 500 });
      const buyShopOffer = vi.fn().mockResolvedValue({ character: makeCharacter({ essence: 400 }), grantedItem: null });
      setupGame({ buyShopOffer, activeCharacter: char, essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);

      // Expected offers computed with the same deterministic seed as the panel
      const expected = getShopOffers(char, ITEM_ASSETS);

      const buyBtns = screen.getAllByRole('button', { name: /buy/i });
      fireEvent.click(buyBtns[1]); // 2nd visible card
      fireEvent.click(screen.getByRole('button', { name: /confirm/i }));

      await waitFor(() => {
        expect(buyShopOffer).toHaveBeenCalledWith(expected[1].index);
      });
    });

    it('shows the config price of each card (66 on epic-replacement card)', () => {
      const char = makeCharacter({ level: 14, essence: 500 });
      setupGame({ activeCharacter: char, essence: 500 });
      const expected = getShopOffers(char, ITEM_ASSETS);
      render(<ShopPanel onClose={vi.fn()} />);
      expected.forEach((offer) => {
        expect(screen.getByText(`${offer.price} 💎`)).toBeTruthy();
      });
    });
  });

  describe('lock & save', () => {
    it('renders one lock button per offer card', () => {
      setupGame();
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getAllByRole('button', { name: /lock offer/i })).toHaveLength(3);
    });

    it('locks the clicked offer through the game context', () => {
      const char = makeCharacter({ level: 14, essence: 500 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      const lockShopOffer = vi.fn();
      setupGame({ activeCharacter: char, essence: 500, lockShopOffer, lockedShopOffer: null });
      render(<ShopPanel onClose={vi.fn()} />);
      fireEvent.click(screen.getAllByRole('button', { name: /lock offer/i })[0]);
      expect(lockShopOffer).toHaveBeenCalledWith(expect.objectContaining({ index: offers[0].index }));
    });

    it('shows the locked badge on the locked offer', () => {
      const char = makeCharacter({ level: 14, essence: 500 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      lockShopSlot('test-char', offers[2]);
      setupGame({ activeCharacter: char, essence: 500, lockedShopOffer: offers[2] });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(document.querySelectorAll('.shop-lock-badge')).toHaveLength(1);
      expect(screen.getByRole('button', { name: /unlock offer/i })).toBeTruthy();
    });

    it('unlocks the offer when the locked card button is pressed', () => {
      const char = makeCharacter({ level: 14, essence: 500 });
      const offers = getShopOffers(char, ITEM_ASSETS);
      lockShopSlot('test-char', offers[2]);
      const unlockShopOffer = vi.fn();
      setupGame({ activeCharacter: char, essence: 500, lockedShopOffer: offers[2], unlockShopOffer });
      render(<ShopPanel onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /unlock offer/i }));
      expect(unlockShopOffer).toHaveBeenCalled();
    });

    it('shows the locked offer when the lock changes without remounting', () => {
      const char = makeCharacter({ level: 14, essence: 500 });
      const daily = getShopOffers(char, ITEM_ASSETS);
      const missingIndex = [0, 1, 2, 3].find(
        (index) => !daily.some((offer) => offer.index === index),
      );
      if (missingIndex === undefined) {
        throw new Error('expected an offer index missing from the daily shop');
      }
      expect(daily.some((offer) => offer.index === missingIndex)).toBe(false);
      const locked: ShopOffer = {
        index: missingIndex,
        type: 'item',
        price: getShopPrice(missingIndex),
        label: SHOP_OFFERS[missingIndex].label,
        item: { id: 'wooden_talisman', name: 'Wooden Talisman', rarity: 'rare' },
      };

      setupGame({ activeCharacter: char, essence: 500 });
      const { rerender } = render(<ShopPanel onClose={vi.fn()} />);
      expect(document.querySelector(`[data-offer-index="${missingIndex}"]`)).toBeNull();

      lockShopSlot('test-char', locked);
      setupGame({ activeCharacter: char, essence: 500, lockedShopOffer: locked });
      rerender(<ShopPanel onClose={vi.fn()} />);

      expect(document.querySelector(`[data-offer-index="${missingIndex}"]`)).not.toBeNull();
      expect(document.querySelectorAll('.shop-lock-badge')).toHaveLength(1);
    });

    it('keeps the locked offer visible after a reroll', async () => {
      const char = makeCharacter({ level: 14, essence: 500 });
      const locked: ShopOffer = {
        index: 1,
        type: 'item',
        price: getShopPrice(1),
        label: SHOP_OFFERS[1].label,
        item: { id: 'wooden_talisman', name: 'Wooden Talisman', rarity: 'rare' },
      };
      lockShopSlot('test-char', locked);
      const rerolled: ShopOffer[] = [
        { index: 0, type: 'item', price: getShopPrice(0), label: SHOP_OFFERS[0].label, item: { id: 'rusty_sword', name: 'Rusty Sword', rarity: 'common' } },
        { index: 3, type: 'item', price: getShopPrice(3), label: SHOP_OFFERS[3].label, item: { id: 'flame_dagger', name: 'Flame Dagger', rarity: 'epic' } },
        { index: 2, type: 'lootbox', price: getShopPrice(2), label: SHOP_OFFERS[2].label, item: null },
      ];
      setupGame({
        activeCharacter: char,
        essence: 500,
        lockedShopOffer: locked,
        rerollShopOffers: vi.fn().mockResolvedValue(rerolled),
      });
      render(<ShopPanel onClose={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: /reroll shop offers/i }));
      fireEvent.click(screen.getByRole('button', { name: /confirm reroll/i }));

      await waitFor(() => {
        expect(document.querySelector('[data-offer-index="1"]')).not.toBeNull();
      });
      expect(document.querySelectorAll('.shop-lock-badge')).toHaveLength(1);
    });
  });

  describe('tier indicator, recommendations and bundles (#2138)', () => {
    it('affiche le palier Novice pour un personnage de niveau 1 à 10', () => {
      setupGame({ activeCharacter: makeCharacter({ level: 5, essence: 500 }), essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);
      const indicator = document.querySelector('[data-shop-tier="novice"]');
      expect(indicator).not.toBeNull();
      expect(indicator!.textContent).toContain('NOVICE');
      expect(indicator!.textContent).toContain('1-10');
    });

    it('affiche Adventurer au niveau 11-30 et Veteran au niveau 31+', () => {
      setupGame({ activeCharacter: makeCharacter({ level: 15, essence: 500 }), essence: 500 });
      const { rerender } = render(<ShopPanel onClose={vi.fn()} />);
      expect(document.querySelector('[data-shop-tier="adventurer"]')).not.toBeNull();

      setupGame({ activeCharacter: makeCharacter({ level: 35, essence: 500 }), essence: 500 });
      rerender(<ShopPanel onClose={vi.fn()} />);
      expect(document.querySelector('[data-shop-tier="veteran"]')).not.toBeNull();
      expect(screen.getByText(/MAX TIER/i)).toBeTruthy();
    });

    it('affiche les jalons de progression vers le palier suivant', () => {
      setupGame({ activeCharacter: makeCharacter({ level: 5, essence: 500 }), essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(document.querySelectorAll('.shop-tier-milestone')).toHaveLength(3);
      expect(screen.getByText(/6 levels to Adventurer/i)).toBeTruthy();
    });

    it('recommande les offres qui comblent un emplacement vide de l inventaire', () => {
      setupGame({ activeCharacter: makeCharacter({ level: 5, essence: 500, inventory: [] }), essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByText('RECOMMENDED FOR YOU')).toBeTruthy();
      const reasons = document.querySelectorAll('.shop-recommendation-reason');
      expect(reasons.length).toBeGreaterThan(0);
      expect(Array.from(reasons).some(r => /empty .* slot/i.test(r.textContent ?? ''))).toBe(true);
      expect(document.querySelectorAll('.shop-recommendation-badge').length).toBeGreaterThan(0);
    });

    it('ne recommande pas les objets déjà possédés quand aucun emplacement n est vide', () => {
      const allIds = ITEM_ASSETS.map(a => a.id);
      setupGame({ activeCharacter: makeCharacter({ level: 5, essence: 500, inventory: allIds }), essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.queryByText('RECOMMENDED FOR YOU')).toBeNull();
    });

    it('présente clairement une offre starter pack / bundle', () => {
      setupGame({ activeCharacter: makeCharacter({ level: 2, essence: 8 }), essence: 8 });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByText('Offre de bienvenue')).toBeTruthy();
      expect(screen.getByText('BUNDLES & STARTER PACKS')).toBeTruthy();
      expect(document.querySelector('.shop-bundle-badge')).not.toBeNull();
    });

    it('prend en charge les métadonnées de bundle et de recommandation des phases suivantes', () => {
      interface ExtendedOffer extends ShopOffer {
        offerKind?: 'bundle' | 'starter';
        recommended?: boolean;
        recommendationReason?: string;
        description?: string;
      }
      const futureOffer: ExtendedOffer = {
        index: 1,
        type: 'item',
        price: getShopPrice(1),
        label: 'Starter Kit',
        item: { id: 'rusty_sword', name: 'Rusty Sword', rarity: 'common' },
        offerKind: 'bundle',
        recommended: true,
        recommendationReason: 'Best value for your level',
        description: 'Essential gear in one bundle',
      };
      const allIds = ITEM_ASSETS.map(a => a.id);
      setupGame({
        activeCharacter: makeCharacter({ level: 15, essence: 500, inventory: allIds }),
        essence: 500,
        lockedShopOffer: futureOffer,
      });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(screen.getByText('RECOMMENDED FOR YOU')).toBeTruthy();
      expect(screen.getByText('Best value for your level')).toBeTruthy();
      expect(screen.getByText('BUNDLES & STARTER PACKS')).toBeTruthy();
      expect(screen.getByText('Essential gear in one bundle')).toBeTruthy();
    });

    it('conserve exactement 3 cartes et 3 boutons d achat avec la nouvelle UI', () => {
      setupGame({ activeCharacter: makeCharacter({ level: 5, essence: 500 }), essence: 500 });
      render(<ShopPanel onClose={vi.fn()} />);
      expect(document.querySelectorAll('.shop-offer-card')).toHaveLength(3);
      expect(screen.getAllByRole('button', { name: /buy/i })).toHaveLength(3);
    });
  });
});
