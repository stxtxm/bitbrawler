import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '../../types/Character';
import type { BossProgress } from '../../utils/bossUtils';

const { estimateSpy } = vi.hoisted(() => ({
  estimateSpy: vi.fn(() => ({
    winChance: 64,
    lossChance: 36,
    averageDamage: 820,
    minDamage: 410,
    maxDamage: 1600,
    attacksToKill: 7,
  })),
}));

vi.mock('../../utils/bossPreview', () => ({
  estimateBossOutcome: estimateSpy,
}));

import { BossScreen } from '../../components/arena/BossScreen';

const character: Character = {
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 25,
  experience: 1200,
  strength: 30,
  vitality: 28,
  dexterity: 24,
  luck: 18,
  intelligence: 16,
  focus: 20,
  hp: 320,
  maxHp: 400,
  wins: 12,
  losses: 3,
  fightsLeft: 4,
  lastFightReset: 0,
};

const progress: BossProgress = {
  bossId: 'void_titan',
  attacksLeft: 3,
  lastAttackReset: Date.now(),
  bossHp: 6500,
  bossMaxHp: 9000,
  bossLevel: 27,
  totalKills: 2,
  firstEncounterAt: 1,
  pityStacks: 2,
  consolationCount: 1,
};

const renderBoss = (overrides: Partial<Parameters<typeof BossScreen>[0]> = {}) => {
  const onFight = vi.fn();
  const onModeChange = vi.fn();
  const { container } = render(
    <BossScreen
      character={character}
      effectiveCharacter={character}
      mode="boss"
      onModeChange={onModeChange}
      bossId="void_titan"
      bossProgress={progress}
      bossUnlocked
      attacksLeft={3}
      canFight
      onFight={onFight}
      {...overrides}
    />,
  );
  return { onFight, onModeChange, container };
};

describe('BossScreen', () => {
  beforeEach(() => {
    estimateSpy.mockClear();
  });

  it('shows the boss, the win/loss estimate and the rewards', () => {
    renderBoss();

    expect(screen.getAllByText('VOID TITAN').length).toBeGreaterThan(0);
    expect(screen.getByText('64%')).toBeInTheDocument();
    expect(screen.getByText('36%')).toBeInTheDocument();
    expect(screen.getByText(/820 DMG \/ ATTACK/)).toBeInTheDocument();
    expect(screen.getByText(/7 ATTACKS TO SLAY/)).toBeInTheDocument();
    expect(screen.getByText('REWARDS')).toBeInTheDocument();
    expect(screen.getAllByText(/\+\d+ XP/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/\+\d+ 💎/).length).toBeGreaterThan(0);
  });

  it('shows the daily attack pips and launches the boss fight', () => {
    const { onFight } = renderBoss();

    expect(screen.getByText('3 / 5 AVAILABLE')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ATTACK BOSS' }));
    expect(onFight).toHaveBeenCalledTimes(1);
  });

  it('locks the screen below the unlock level', () => {
    renderBoss({
      character: { ...character, level: 10 },
      effectiveCharacter: { ...character, level: 10 },
      bossUnlocked: false,
      canFight: false,
      bossProgress: { ...progress, bossHp: 9000, pityStacks: 0 },
    });

    expect(screen.getByText('BOSS LOCKED')).toBeInTheDocument();
    expect(screen.getByText('REACH LEVEL 20 TO CHALLENGE')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'LOCKED LVL 20' })).toBeDisabled();
    expect(screen.queryByText('64%')).not.toBeInTheDocument();
  });

  it('marks the boss tab as active and switches to PvE', () => {
    const { onModeChange } = renderBoss();

    expect(screen.getByRole('tab', { name: /BOSS/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: /PVE/ }));
    expect(onModeChange).toHaveBeenCalledWith('pve');
  });

  it('hides the consolation rewards once the daily cap is reached', () => {
    renderBoss({
      bossProgress: { ...progress, consolationCount: 5 },
    });

    expect(screen.getByText('NO CONSOLATION LEFT TODAY')).toBeInTheDocument();
  });

  it('switches to the abyssal monarch theme', () => {
    const { container } = render(
      <BossScreen
        character={{ ...character, level: 58 }}
        effectiveCharacter={{ ...character, level: 58 }}
        mode="boss"
        onModeChange={vi.fn()}
        bossId="abyssal_monarch"
        bossProgress={{ ...progress, bossId: 'abyssal_monarch' }}
        bossUnlocked
        attacksLeft={2}
        canFight
        onFight={vi.fn()}
      />,
    );

    expect(screen.getAllByText('FROSTPEAK MONARCH').length).toBeGreaterThan(0);
    expect(container.querySelector('.boss-screen')).toHaveAttribute('data-boss', 'abyssal_monarch');
    expect(screen.getByText('SUMMIT RAID')).toBeInTheDocument();
  });

  it('shows boss selector after first kill and allows training on Void Titan while next boss is locked', () => {
    const onSelectBoss = vi.fn();
    renderBoss({
      nextBossVisible: true,
      stoneBossVisible: true,
      stoneUnlocked: false,
      abyssalBossVisible: false,
      abyssalUnlocked: false,
      voidTitanKills: 1,
      selectedBossId: 'void_titan',
      onSelectBoss,
    });

    expect(screen.getByRole('radiogroup', { name: 'Boss target' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /VOID TITAN/i })).toHaveAttribute('aria-checked', 'true');
    const stone = screen.getByRole('radio', { name: /STONE COLOSSUS/i });
    expect(stone).toHaveAttribute('aria-checked', 'false');
    expect(stone.className).toContain('locked');
    expect(stone).toBeDisabled();
    expect(screen.getByText(/LOCKED LVL 40/)).toBeInTheDocument();
    fireEvent.click(stone);
    expect(onSelectBoss).not.toHaveBeenCalled();
  });

  it('allows selecting unlocked Frostpeak boss (lvl 60) after stone boss kill', () => {
    const onSelectBoss = vi.fn();
    renderBoss({
      bossId: 'abyssal_monarch',
      bossProgress: { ...progress, bossId: 'abyssal_monarch', bossLevel: 60, bossMaxHp: 12000, bossHp: 12000 },
      nextBossVisible: true,
      stoneBossVisible: true,
      abyssalBossVisible: true,
      stoneUnlocked: true,
      abyssalUnlocked: true,
      voidTitanKills: 2,
      stoneKills: 1,
      selectedBossId: 'abyssal_monarch',
      onSelectBoss,
      character: { ...character, level: 60 },
      effectiveCharacter: { ...character, level: 60 },
    });

    const frostpeak = screen.getByRole('radio', { name: /FROSTPEAK/i });
    expect(frostpeak).toHaveAttribute('aria-checked', 'true');
    expect(frostpeak.className).not.toContain('locked');
    fireEvent.click(screen.getByRole('radio', { name: /VOID TITAN/i }));
    expect(onSelectBoss).toHaveBeenCalledWith('void_titan');
  });

  it('shows Eclipse Warden card locked under unlock threshold', () => {
    const onSelectBoss = vi.fn();
    renderBoss({
      nextBossVisible: true,
      stoneBossVisible: true,
      abyssalBossVisible: true,
      stoneUnlocked: true,
      abyssalUnlocked: true,
      abyssalKills: 1,
      voidTitanKills: 2,
      stoneKills: 1,
      character: { ...character, level: 60 },
      effectiveCharacter: { ...character, level: 60 },
      onSelectBoss,
    });

    const eclipse = screen.getByRole('radio', { name: /ECLIPSE WARDEN/i });
    expect(eclipse).toBeInTheDocument();
    expect(eclipse).toBeDisabled();
    expect(eclipse.className).toContain('locked');
    expect(screen.getByText('LOCKED LVL 60')).toBeInTheDocument();
    fireEvent.click(eclipse);
    expect(onSelectBoss).not.toHaveBeenCalledWith('eclipse_warden');
  });

  it('unlocks Eclipse Warden with lvl 60 and one abyssal_monarch kill', () => {
    const onSelectBoss = vi.fn();
    renderBoss({
      nextBossVisible: true,
      stoneBossVisible: true,
      abyssalBossVisible: true,
      stoneUnlocked: true,
      abyssalUnlocked: true,
      abyssalKills: 1,
      voidTitanKills: 2,
      stoneKills: 1,
      character: {
        ...character,
        level: 60,
        bossProgresses: {
          abyssal_monarch: { ...progress, bossId: 'abyssal_monarch', totalKills: 1 },
          eclipse_warden: { ...progress, bossId: 'eclipse_warden', totalKills: 2 },
        },
      },
      effectiveCharacter: { ...character, level: 60 },
      onSelectBoss,
    });

    const eclipse = screen.getByRole('radio', { name: /ECLIPSE WARDEN/i });
    expect(eclipse).not.toBeDisabled();
    expect(eclipse.className).not.toContain('locked');
    expect(screen.getByText('GATE RAID')).toBeInTheDocument();
    expect(screen.getAllByText('☠ 2').length).toBeGreaterThan(0);
    fireEvent.click(eclipse);
    expect(onSelectBoss).toHaveBeenCalledWith('eclipse_warden');
  });

  it('shows GATE RAID rank for eclipse boss', () => {
    renderBoss({
      bossId: 'eclipse_warden',
      bossProgress: { ...progress, bossId: 'eclipse_warden', bossLevel: 64, bossMaxHp: 15000, bossHp: 15000 },
      nextBossVisible: true,
      stoneBossVisible: true,
      abyssalBossVisible: true,
      stoneUnlocked: true,
      abyssalUnlocked: true,
      abyssalKills: 1,
      character: {
        ...character,
        level: 60,
        bossProgresses: {
          abyssal_monarch: { ...progress, bossId: 'abyssal_monarch', totalKills: 1 },
        },
      },
      effectiveCharacter: { ...character, level: 60 },
    });

    expect(screen.getAllByText('GATE RAID').length).toBeGreaterThan(0);
    expect(screen.getAllByText('ECLIPSE WARDEN').length).toBeGreaterThan(0);
  });

  it('shows phase banner and flash/bump tells when phase changes', () => {
    renderBoss({
      bossPhase: 2,
      lastBossPhaseChange: {
        fromPhase: 1,
        toPhase: 2,
        previousHp: 680,
        currentHp: 660,
        maxHp: 1000,
      },
    });

    expect(screen.getByRole('status', { name: 'PHASE 2' })).toBeInTheDocument();
    expect(document.querySelector('.boss-hp-bar')?.className).toContain('phase-tell-warn');
    expect(document.querySelector('.boss-stage')?.className).toContain('phase-tell-warn');
    expect(document.querySelector('.boss-sprite-wrap.boss')?.className).toContain('phase-tell-bump');
  });

  it('shows danger tell for phase 3', () => {
    renderBoss({
      bossPhase: 3,
      lastBossPhaseChange: {
        fromPhase: 2,
        toPhase: 3,
        previousHp: 340,
        currentHp: 320,
        maxHp: 1000,
      },
    });

    expect(screen.getByRole('status', { name: 'PHASE 3' })).toBeInTheDocument();
    expect(document.querySelector('.boss-hp-bar')?.className).toContain('phase-tell-danger');
    expect(document.querySelector('.boss-stage')?.className).toContain('phase-tell-danger');
  });

  it('does not show phase banner when there is no phase change', () => {
    renderBoss({
      bossPhase: 1,
      lastBossPhaseChange: null,
    });

    expect(screen.queryByRole('status', { name: /PHASE/ })).not.toBeInTheDocument();
    expect(document.querySelector('.boss-hp-bar')?.className).not.toContain('phase-tell-');
  });

  it('telegraphs the current phase attack pattern (#2088)', () => {
    const { container, rerender } = render(
      <BossScreen
        character={character}
        effectiveCharacter={character}
        mode="boss"
        onModeChange={vi.fn()}
        bossId="void_titan"
        bossProgress={{ ...progress, bossHp: 9000, bossMaxHp: 9000 }}
        bossUnlocked
        attacksLeft={3}
        canFight
        onFight={vi.fn()}
        bossPhase={1}
      />,
    );
    expect(container.querySelector('.boss-phase-cue')).toBeNull();

    rerender(
      <BossScreen
        character={character}
        effectiveCharacter={character}
        mode="boss"
        onModeChange={vi.fn()}
        bossId="void_titan"
        bossProgress={{ ...progress, bossHp: 5500, bossMaxHp: 9000 }}
        bossUnlocked
        attacksLeft={3}
        canFight
        onFight={vi.fn()}
        bossPhase={2}
      />,
    );
    expect(container.querySelector('.boss-phase-cue')?.textContent).toMatch(/HEAVY/);

    rerender(
      <BossScreen
        character={character}
        effectiveCharacter={character}
        mode="boss"
        onModeChange={vi.fn()}
        bossId="void_titan"
        bossProgress={{ ...progress, bossHp: 2000, bossMaxHp: 9000 }}
        bossUnlocked
        attacksLeft={3}
        canFight
        onFight={vi.fn()}
        bossPhase={3}
      />,
    );
    expect(container.querySelector('.boss-phase-cue')?.textContent).toMatch(/HEAVY.*REGEN/);
  });

  describe('attunement gauge', () => {
    it('shows four crystals, none lit and +0% without accumulated damage', () => {
      const { container } = renderBoss({
        bossProgress: { ...progress, totalDamageDealt: 0 },
      });

      expect(screen.getByText('ATTUNEMENT +0%')).toBeInTheDocument();
      expect(container.querySelectorAll('.attunement-crystal')).toHaveLength(4);
      expect(container.querySelectorAll('.attunement-crystal.active')).toHaveLength(0);
      expect(screen.getByText('+43% à 5 000')).toBeInTheDocument();
    });

    it('treats a missing totalDamageDealt as zero', () => {
      const { container } = renderBoss();

      expect(screen.getByText('ATTUNEMENT +0%')).toBeInTheDocument();
      expect(container.querySelectorAll('.attunement-crystal.active')).toHaveLength(0);
    });

    it('lights the first crystal and shows the next tier at 5 000 damage', () => {
      const { container } = renderBoss({
        bossProgress: { ...progress, totalDamageDealt: 5000 },
      });

      expect(screen.getByText('ATTUNEMENT +43%')).toBeInTheDocument();
      expect(container.querySelectorAll('.attunement-crystal.active')).toHaveLength(1);
      expect(screen.getByText('+45% à 15 000')).toBeInTheDocument();
    });

    it('lights all four crystals at the +50% cap (level 25 bonus included) and hides the next tier', () => {
      const { container } = renderBoss({
        bossProgress: { ...progress, totalDamageDealt: 60000 },
      });

      expect(screen.getByText('ATTUNEMENT +50%')).toBeInTheDocument();
      expect(container.querySelectorAll('.attunement-crystal.active')).toHaveLength(4);
      expect(screen.queryByText(/à 60 000/)).not.toBeInTheDocument();
    });

    it('caps above 60 000 damage', () => {
      const { container } = renderBoss({
        bossProgress: { ...progress, totalDamageDealt: 250000 },
      });

      expect(screen.getByText('ATTUNEMENT +50%')).toBeInTheDocument();
      expect(container.querySelectorAll('.attunement-crystal.active')).toHaveLength(4);
    });

    it.each([
      [4999, 0],
      [5000, 1],
      [14999, 1],
      [15000, 2],
      [29999, 2],
      [30000, 3],
      [59999, 3],
      [60000, 4],
    ])('at %i accumulated damage, lights %i crystals', (damage, crystals) => {
      const { container } = renderBoss({
        bossProgress: { ...progress, totalDamageDealt: damage },
      });

      expect(container.querySelectorAll('.attunement-crystal.active')).toHaveLength(crystals);
    });
  });
});
