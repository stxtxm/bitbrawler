import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ActionPanel } from '../../components/arena/ActionPanel';

const renderPanel = (overrides: Parameters<typeof ActionPanel>[0] = {}) => {
  const onFight = vi.fn();
  const onModeChange = vi.fn();
  render(
    <ActionPanel
      onFight={onFight}
      onModeChange={onModeChange}
      {...overrides}
    />,
  );
  return { onFight, onModeChange };
};

describe('ActionPanel', () => {
  it('renders PvE as an idle hunt with no manual fight button', () => {
    renderPanel({ mode: 'pve', fightsLeft: 3, canFight: true });

    expect(screen.getByText('IDLE HUNT')).toBeInTheDocument();
    expect(screen.getByText('AUTO-BATTLE RUNNING')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'FIGHT!' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /PVE/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('renders the PvP fight CTA and triggers the fight', () => {
    const { onFight } = renderPanel({ mode: 'pvp', fightsLeft: 3, canFight: true });

    expect(screen.getByText('BATTLE ENERGY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT!' }));
    expect(onFight).toHaveBeenCalledTimes(1);
  });

  it('shows REST NOW when PvP energy is exhausted', () => {
    renderPanel({ mode: 'pvp', fightsLeft: 0, canFight: false });

    const rest = screen.getByRole('button', { name: 'REST NOW' });
    expect(rest).toBeDisabled();
  });

  it('switches mode through the bottom tabs', () => {
    const { onModeChange } = renderPanel({ mode: 'pve' });

    fireEvent.click(screen.getByRole('tab', { name: /PVP/ }));
    expect(onModeChange).toHaveBeenCalledWith('pvp');

    fireEvent.click(screen.getByRole('tab', { name: /BOSS/ }));
    expect(onModeChange).toHaveBeenCalledWith('boss');
  });

  it('renders midday refill cap and tag when available', () => {
    renderPanel({
      mode: 'pvp',
      fightsLeft: 7,
      maxDailyFights: 7,
      canFight: true,
      middayRefillActive: true,
      middayRefillRemaining: 2,
    });

    expect(screen.getByText('7 / 7 AVAILABLE')).toBeInTheDocument();
    expect(screen.getByText('+2 MIDDAY')).toBeInTheDocument();
    expect(document.querySelectorAll('.mini-pip')).toHaveLength(7);
  });

  it('hides midday tag when refill is unavailable', () => {
    renderPanel({
      mode: 'pvp',
      fightsLeft: 5,
      maxDailyFights: 7,
      canFight: true,
      middayRefillActive: true,
      middayRefillRemaining: 0,
    });

    expect(screen.getByText('5 / 7 AVAILABLE')).toBeInTheDocument();
    expect(screen.queryByText('+2 MIDDAY')).not.toBeInTheDocument();
  });

  it('keeps PvP view behavior unchanged', () => {
    const { onFight } = renderPanel({
      mode: 'pvp',
      fightsLeft: 2,
      canFight: true,
    });

    expect(screen.getByText('BATTLE ENERGY')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /field ops|raid boss|pve operation/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT!' }));
    expect(onFight).toHaveBeenCalledTimes(1);
  });

  it('affiche la carte Tactical Intel en PvP quand un adversaire est preview et aucune garde active', () => {
    renderPanel({
      mode: 'pvp',
      fightsLeft: 3,
      canFight: true,
      tacticalOpponent: { name: 'Brute', strength: 20, vitality: 15, dexterity: 5, luck: 5, focus: 5, maxHp: 200, hp: 200 } as unknown as import('../../types/Character').Character,
      tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
      suggestedCounter: null,
      onSuggestCounter: vi.fn(),
      onOpenInventory: vi.fn(),
    });

    expect(screen.getByTestId('tactical-intel-card')).toBeInTheDocument();
    expect(screen.getByText('BRUTE')).toBeInTheDocument();
  });

  it('n affiche pas la carte Tactical Intel en PvE', () => {
    renderPanel({
      mode: 'pve',
      tacticalOpponent: { name: 'Brute', strength: 20 } as never,
      tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
      suggestedCounter: null,
      onSuggestCounter: vi.fn(),
      onOpenInventory: vi.fn(),
    });

    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();
  });

  it('n affiche pas la carte Tactical Intel quand un combat est en attente ou en auto mode', () => {
    const base = {
      mode: 'pvp' as const,
      fightsLeft: 3,
      canFight: true,
      tacticalOpponent: { name: 'Brute', strength: 20, vitality: 15, dexterity: 5, luck: 5, focus: 5, maxHp: 200, hp: 200 } as unknown as import('../../types/Character').Character,
      tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
      suggestedCounter: null,
      onSuggestCounter: vi.fn(),
      onOpenInventory: vi.fn(),
    };
    const { rerender } = render(
      <ActionPanel {...base} hasPendingFight={true} autoMode={false} onFight={vi.fn()} onModeChange={vi.fn()} />,
    );
    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();

    rerender(
      <ActionPanel {...base} hasPendingFight={false} autoMode={true} onFight={vi.fn()} onModeChange={vi.fn()} />,
    );
    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();
  });

  it('affiche Tactical Lens et Tactical Intel ensemble sans remplacer le Lens', () => {
    const onOpenInventory = vi.fn();
    renderPanel({
      mode: 'pvp',
      fightsLeft: 3,
      canFight: true,
      tacticalOpponent: { name: 'Brute', seed: 'brute-seed', gender: 'male', strength: 20, vitality: 15, dexterity: 5, luck: 5, focus: 5, maxHp: 200, hp: 200 } as unknown as import('../../types/Character').Character,
      tacticalHint: {
        defenderArchetype: 'tank',
        defenderWeakness: 'fire',
        defenderWeaponElement: undefined,
        playerWeaponElement: undefined,
        hintText: 'Tanky bruiser — exploit FIRE weakness (Fire Sword)',
        hintKind: 'neutral',
        hasSwitchOption: false,
      },
      tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
      suggestedCounter: { itemName: 'Bone Dagger', reason: '+3 DEXTERITY VS BRUTE' },
      onSuggestCounter: vi.fn(),
      onOpenInventory,
    });

    expect(screen.getByTestId('tactical-lens')).toBeInTheDocument();
    expect(screen.getByTestId('tactical-intel-card')).toBeInTheDocument();
  });

  it("masque l'ascension sous le niveau 30", () => {
    renderPanel({ mode: 'pve', characterLevel: 29, ascensionLevel: 0, onAscensionChange: vi.fn() });

    expect(screen.queryByRole('group', { name: 'Ascension' })).not.toBeInTheDocument();
  });

  it("affiche l'opt-in d'ascension au niveau 30 et envoie le palier 1 depuis 0", () => {
    const onAscensionChange = vi.fn();
    renderPanel({ mode: 'pve', characterLevel: 30, ascensionLevel: 0, onAscensionChange });

    expect(screen.getByRole('group', { name: 'Ascension' })).toBeInTheDocument();
    expect(screen.getByText('OPT-IN')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Increase ascension level' }));
    expect(onAscensionChange).toHaveBeenCalledWith(1);
  });

  it('affiche le palier courant et incrémente', () => {
    const onAscensionChange = vi.fn();
    renderPanel({ mode: 'pve', characterLevel: 45, ascensionLevel: 4, onAscensionChange });

    expect(screen.getByText('4 / 10')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Increase ascension level' }));
    expect(onAscensionChange).toHaveBeenCalledWith(5);
  });

  it('désactive le + au palier maximum', () => {
    renderPanel({ mode: 'pve', characterLevel: 60, ascensionLevel: 10, onAscensionChange: vi.fn() });

    expect(screen.getByRole('button', { name: 'Increase ascension level' })).toBeDisabled();
  });

  it('affiche le bouton +1 COMBAT AVEC PUB seulement à court de combats avec une pub disponible', () => {
    const onClaimRewardedFight = vi.fn();
    renderPanel({
      mode: 'pvp',
      fightsLeft: 0,
      canFight: false,
      canClaimRewardedFight: true,
      onClaimRewardedFight,
    });

    const claim = screen.getByRole('button', { name: /\+1 COMBAT AVEC PUB/ });
    fireEvent.click(claim);
    expect(onClaimRewardedFight).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'REST NOW' })).toBeInTheDocument();
  });

  it('masque le bouton rewarded quand des combats restent ou la pub est indisponible', () => {
    const claimName = /\+1 COMBAT AVEC PUB/;
    const { rerender } = render(
      <ActionPanel
        mode="pvp"
        fightsLeft={1}
        canClaimRewardedFight
        onClaimRewardedFight={vi.fn()}
        onFight={vi.fn()}
        onModeChange={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: claimName })).not.toBeInTheDocument();

    rerender(
      <ActionPanel
        mode="pvp"
        fightsLeft={0}
        canClaimRewardedFight={false}
        onClaimRewardedFight={vi.fn()}
        onFight={vi.fn()}
        onModeChange={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: claimName })).not.toBeInTheDocument();

    rerender(
      <ActionPanel
        mode="pve"
        fightsLeft={0}
        canClaimRewardedFight
        onClaimRewardedFight={vi.fn()}
        onFight={vi.fn()}
        onModeChange={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: claimName })).not.toBeInTheDocument();
  });

  it('transmet onSuggestCounter et onOpenInventory a TacticalIntelCard', () => {
    const onSuggestCounter = vi.fn();
    const onOpenInventory = vi.fn();
    renderPanel({
      mode: 'pvp',
      fightsLeft: 3,
      canFight: true,
      tacticalOpponent: { name: 'Brute', strength: 20, vitality: 15, dexterity: 5, luck: 5, focus: 5, maxHp: 200, hp: 200 } as unknown as import('../../types/Character').Character,
      tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
      suggestedCounter: null,
      onSuggestCounter,
      onOpenInventory,
    });

    fireEvent.click(screen.getByTestId('tactical-intel-suggest-btn'));
    expect(onSuggestCounter).toHaveBeenCalledTimes(1);
    expect(onOpenInventory).not.toHaveBeenCalled();
  });

  it('replie les conseils tactiques par défaut sur mobile, et les déplie au tap', () => {
    const original = window.innerWidth;
    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 412 });
      renderPanel({
        mode: 'pvp',
        fightsLeft: 3,
        canFight: true,
        tacticalOpponent: { name: 'Brute', strength: 20, vitality: 15, dexterity: 5, luck: 5, focus: 5, maxHp: 200, hp: 200 } as unknown as import('../../types/Character').Character,
        tacticalIntel: { archetype: 'BRUTE', advice: 'LES BRUTES CRAIGNENT LES BURSTS DEX' },
        suggestedCounter: null,
        onSuggestCounter: vi.fn(),
        onOpenInventory: vi.fn(),
      });

      const fold = screen.getByTestId('tactical-fold');
      const toggle = screen.getByRole('button', { name: /conseil tactique/i });
      expect(fold).toHaveAttribute('data-open', 'false');
      expect(toggle).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(toggle);
      expect(fold).toHaveAttribute('data-open', 'true');
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: original });
    }
  });
});

describe('ActionPanel rival banner', () => {
  it('affiche le rival et son H2H en PvP et lance le combat rival', () => {
    const onFightRival = vi.fn();
    renderPanel({
      mode: 'pvp',
      fightsLeft: 3,
      canFight: true,
      rivalHeadline: 'RIVAL: Kael (3-2 contre toi)',
      onFightRival,
    });

    expect(screen.getByText('RIVAL: Kael (3-2 contre toi)')).toBeInTheDocument();
    expect(screen.getByText('REVANCHE ?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'REVANCHE' }));
    expect(onFightRival).toHaveBeenCalledTimes(1);
  });

  it('masque la bannière rival en PvE ou quand aucun rival n’est connu', () => {
    const base = { onFight: vi.fn(), onModeChange: vi.fn(), onFightRival: vi.fn() };
    const { rerender } = render(
      <ActionPanel {...base} mode="pve" rivalHeadline="RIVAL: Kael" />,
    );
    expect(screen.queryByText('RIVAL: Kael')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'REVANCHE' })).not.toBeInTheDocument();

    rerender(<ActionPanel {...base} mode="pvp" />);
    expect(screen.queryByRole('button', { name: 'REVANCHE' })).not.toBeInTheDocument();
  });

  it('désactive le CTA rival quand le combat PvP est impossible ou en matchmaking', () => {
    const base = {
      mode: 'pvp' as const,
      rivalHeadline: 'RIVAL: Kael',
      onFight: vi.fn(),
      onModeChange: vi.fn(),
      onFightRival: vi.fn(),
    };
    const { rerender } = render(<ActionPanel {...base} canFight={false} />);
    expect(screen.getByRole('button', { name: 'REVANCHE' })).toBeDisabled();

    rerender(<ActionPanel {...base} canFight={true} matchmaking={true} />);
    expect(screen.getByRole('button', { name: 'REVANCHE' })).toBeDisabled();

    rerender(<ActionPanel {...base} canFight={false} isOfflineMode={true} />);
    expect(screen.getByRole('button', { name: 'REVANCHE' })).toBeDisabled();

    rerender(<ActionPanel {...base} canFight={false} hasPendingFight={true} />);
    expect(screen.getByRole('button', { name: 'REVANCHE' })).toBeDisabled();

    rerender(<ActionPanel {...base} canFight={false} autoMode={true} />);
    expect(screen.getByRole('button', { name: 'REVANCHE' })).toBeDisabled();
  });
});
