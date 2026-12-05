import { render, screen, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ActionPanel } from '../../components/arena/ActionPanel';

const renderPanel = (overrides: Parameters<typeof ActionPanel>[0] = {}) => {
  const onFight = vi.fn();
  const onModeChange = vi.fn();
  const onPveSubModeChange = vi.fn();
  render(
    <ActionPanel
      onFight={onFight}
      onModeChange={onModeChange}
      onPveSubModeChange={onPveSubModeChange}
      {...overrides}
    />,
  );
  return { onFight, onModeChange, onPveSubModeChange };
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

  it('renders a two-position FIELD OPS / RAID BOSS selector in PvE', () => {
    const { onPveSubModeChange } = renderPanel({
      mode: 'pve',
      characterLevel: 30,
      pveSubMode: 'field_ops',
    });

    const group = screen.getByRole('group', { name: /field ops|raid boss|pve operation/i });
    expect(group).toBeInTheDocument();
    const fieldOps = screen.getByRole('button', { name: /FIELD OPS/i });
    const raidBoss = screen.getByRole('button', { name: /RAID BOSS/i });
    expect(fieldOps).toHaveAttribute('aria-pressed', 'true');
    expect(raidBoss).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(raidBoss);
    expect(onPveSubModeChange).toHaveBeenCalledWith('raid_boss');
  });

  it('shows unlock gating before level 5 for both PvE sub-modes', () => {
    renderPanel({ mode: 'pve', characterLevel: 3, pveSubMode: 'field_ops' });

    const fieldOps = screen.getByRole('button', { name: /FIELD OPS/i });
    const raidBoss = screen.getByRole('button', { name: /RAID BOSS/i });
    expect(fieldOps).toBeDisabled();
    expect(raidBoss).toBeDisabled();
    expect(screen.getAllByText(/UNLOCKS AT LVL 5/i)).toHaveLength(2);
  });

  it('keeps PvP view behavior unchanged with sub-mode props present', () => {
    const { onFight } = renderPanel({
      mode: 'pvp',
      fightsLeft: 2,
      canFight: true,
      characterLevel: 30,
      pveSubMode: 'raid_boss',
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
      <ActionPanel {...base} hasPendingFight={true} autoMode={false} onFight={vi.fn()} onModeChange={vi.fn()} onPveSubModeChange={vi.fn()} />,
    );
    expect(screen.queryByTestId('tactical-intel-card')).not.toBeInTheDocument();

    rerender(
      <ActionPanel {...base} hasPendingFight={false} autoMode={true} onFight={vi.fn()} onModeChange={vi.fn()} onPveSubModeChange={vi.fn()} />,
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
});
