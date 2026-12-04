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
});
