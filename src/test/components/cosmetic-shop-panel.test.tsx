import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { CosmeticShopPanel } from '../../components/forge/CosmeticShopPanel';
import { useGame } from '../../context/GameContext';
import { useNotification } from '../../hooks/useNotification';
import { clearCosmetics, getEquippedCosmetic, grantCosmetic, isOwned } from '../../utils/cosmeticStorage';
import { COSMETIC_CATALOG } from '../../data/cosmeticCatalog';
import type { Character } from '../../types/Character';

vi.mock('../../context/GameContext', () => ({
  useGame: vi.fn(),
}));

vi.mock('../../hooks/useNotification', () => ({
  useNotification: vi.fn(),
}));

vi.mock('../../hooks/useSound', () => ({
  useSound: vi.fn(() => ({ play: vi.fn(), enabled: true, setEnabled: vi.fn(), setVolume: vi.fn() })),
}));

const mockUseGame = useGame as unknown as ReturnType<typeof vi.fn>;
const mockUseNotification = useNotification as unknown as ReturnType<typeof vi.fn>;

const CHAR = 'char-1595';

const character: Character = {
  id: CHAR,
  seed: 'seed-1595',
  name: 'Pixel Shopper',
  gender: 'female',
  level: 12,
  experience: 300,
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
  lastFightReset: 0,
  inventory: [],
  essence: 500,
  itemUpgrades: {},
};

const getCatalogItem = (id: string) => {
  const item = COSMETIC_CATALOG.find((entry) => entry.id === id);
  if (!item) throw new Error(`Missing cosmetic ${id}`);
  return item;
};

const avatar = getCatalogItem('avatar_ember');
const pack = getCatalogItem('pack_haunted');

const notify = vi.fn();
const spendEssence = vi.fn();

describe('CosmeticShopPanel', () => {
  beforeEach(() => {
    clearCosmetics();
    localStorage.clear();
    notify.mockClear();
    spendEssence.mockReset();
    spendEssence.mockResolvedValue({ ...character, essence: 380 });
    mockUseGame.mockReturnValue({ activeCharacter: character, essence: 500, spendEssence });
    mockUseNotification.mockReturnValue({ notify });
  });

  it('affiche le badge anti-P2W, les familles et les prix fixes du catalogue', () => {
    render(<CosmeticShopPanel onClose={vi.fn()} />);

    expect(screen.getByText(/ZÉRO IMPACT COMBAT/)).toBeInTheDocument();
    expect(screen.getByText('AVATARS')).toBeInTheDocument();
    expect(screen.getByText('TRAÎNÉES')).toBeInTheDocument();
    expect(screen.getByText('CADRES')).toBeInTheDocument();
    expect(screen.getByText('PACKS SAISONNIERS')).toBeInTheDocument();

    for (const item of COSMETIC_CATALOG) {
      expect(screen.getByText(item.label)).toBeInTheDocument();
      expect(screen.getByText(`${item.price} 💎`)).toBeInTheDocument();
    }
  });

  it("achète l'item ciblé au prix fixe après confirmation et le marque possédé", async () => {
    render(<CosmeticShopPanel onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Acheter ${avatar.label}` }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText(`${avatar.price} 💎`)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: "Confirmer l'achat" }));

    await waitFor(() => expect(spendEssence).toHaveBeenCalledWith(avatar.price));
    expect(isOwned(CHAR, avatar.id)).toBe(true);
    await waitFor(() => expect(screen.getByText('POSSÉDÉ')).toBeInTheDocument());
    expect(notify).toHaveBeenCalledWith(`${avatar.label} acheté !`, 'success', 3000);
  });

  it("refuse l'achat et prévient le joueur quand l'essence est insuffisante", async () => {
    spendEssence.mockResolvedValueOnce(null);
    render(<CosmeticShopPanel onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Acheter ${avatar.label}` }));
    fireEvent.click(screen.getByRole('button', { name: "Confirmer l'achat" }));

    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        expect.stringContaining("Pas assez d'essence"),
        'error',
        3000,
      ),
    );
    expect(isOwned(CHAR, avatar.id)).toBe(false);
  });

  it("n'achète rien si la confirmation est annulée", () => {
    render(<CosmeticShopPanel onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Acheter ${avatar.label}` }));
    fireEvent.click(screen.getByRole('button', { name: 'ANNULER' }));

    expect(spendEssence).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('équipe un cosmétique possédé et affiche son état équipé', () => {
    grantCosmetic(CHAR, avatar.id);
    render(<CosmeticShopPanel onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: `Équiper ${avatar.label}` }));

    expect(getEquippedCosmetic(CHAR, 'avatar')?.id).toBe(avatar.id);
    expect(screen.getByText('ÉQUIPÉ')).toBeInTheDocument();
    expect(notify).toHaveBeenCalledWith(`${avatar.label} équipé !`, 'success', 3000);
  });

  it('affiche POSSÉDÉ sans bouton équiper pour un pack saisonnier', () => {
    grantCosmetic(CHAR, pack.id);
    render(<CosmeticShopPanel onClose={vi.fn()} />);

    expect(screen.getByText('POSSÉDÉ')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Équiper ${pack.label}` })).toBeNull();
  });
});
