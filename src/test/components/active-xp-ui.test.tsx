import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CharacterDisplay } from '../../components/arena/CharacterDisplay';
import { ExperienceBar } from '../../components/arena/ExperienceBar';
import { StatsPanel } from '../../components/arena/StatsPanel';
import type { ArenaIdleViewModel, ArenaStatOption } from '../../components/arena/arenaTypes';
import type { Character } from '../../types/Character';

const character: Character = {
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 3,
  experience: 1000,
  strength: 8,
  vitality: 7,
  dexterity: 6,
  luck: 5,
  intelligence: 4,
  focus: 5,
  hp: 44,
  maxHp: 56,
  wins: 2,
  losses: 1,
  fightsLeft: 3,
  lastFightReset: 0,
};

const statOptions: ArenaStatOption[] = [
  { key: 'strength', label: 'STR', value: 8, hint: 'Damage', icon: 'strength' },
];

const idle: ArenaIdleViewModel = {
  currentMonster: 'goblin',
  scenePhase: 'running',
  lastCombatResult: null,
  lastCombatXp: 18,
  offlineGains: null,
  clearOfflineGains: vi.fn(),
  currentStreak: 0,
  streakMilestone: null,
  efficiency: 1.2,
  xpPerMinute: 12,
  essencePerMinute: null,
  powerRatio: 1.4,
  remainingSeconds: 125,
  recentLevelUp: null,
  idleFightsCount: 4,
  totalKills: 9,
  efficiencyData: null,
};

const renderExperienceBar = (activeXp?: number, idleXp?: number) => render(
  <ExperienceBar
    xpText="10 / 100 XP"
    xpPercentage={10}
    xpBarAnimating={false}
    isMaxLevel={false}
    showXpGain={false}
    lastXpGain={null}
    activeXp={activeXp}
    idleXp={idleXp}
  />,
);

describe('ExperienceBar — active XP contribution', () => {
  it('renders the active vs idle XP split bar and legend', () => {
    const { container } = renderExperienceBar(400, 600);

    const bar = screen.getByRole('img', { name: /active XP 400 of 1[,\s\u202f]000 \(40%\), idle XP 600/i });
    expect(bar).toBeInTheDocument();
    expect(container.querySelector('.active-xp-contribution-fill.active')).toHaveStyle({ width: '40%' });
    expect(container.querySelector('.active-xp-contribution-fill.idle')).toHaveStyle({ width: '60%' });
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText(/ACTIVE 400/)).toBeInTheDocument();
    expect(screen.getByText(/IDLE 600/)).toBeInTheDocument();
  });

  it('avoids NaN when total XP is zero', () => {
    const { container } = renderExperienceBar(0, 0);

    expect(container.querySelector('.active-xp-contribution-fill.active')).toHaveStyle({ width: '0%' });
    expect(container.querySelector('.active-xp-contribution-fill.idle')).toHaveStyle({ width: '0%' });
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('omits the contribution bar when active/idle XP are not provided', () => {
    const { container } = renderExperienceBar();

    expect(container.querySelector('.active-xp-contribution')).toBeNull();
  });
});

const renderStatsPanel = (char: Character, pveMode = false) => render(
  <StatsPanel
    effectiveCharacter={char}
    pveMode={pveMode}
    statOptions={statOptions}
    idle={idle}
  />,
);

describe('StatsPanel — active XP milestones', () => {
  it('shows progress toward the first 10,000 active XP milestone', () => {
    const { container } = renderStatsPanel({ ...character, activeXp: 5_000 });

    expect(screen.getByText(/5[,.\s\u202f]*000 \/ 10[,.\s\u202f]*000 XP/)).toBeInTheDocument();
    expect(screen.getByText(/5[,.\s\u202f]*000 XP to next/)).toBeInTheDocument();
    expect(screen.getByText('0/4')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Active XP milestone progress' });
    expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(container.querySelector('.active-xp-milestone-fill')).toHaveStyle({ width: '50%' });
  });

  it('advances to the next threshold after reaching the first milestone', () => {
    renderStatsPanel({ ...character, activeXp: 60_000 });

    expect(screen.getByText(/60[,.\s\u202f]*000 \/ 100[,.\s\u202f]*000 XP/)).toBeInTheDocument();
    expect(screen.getByText(/40[,.\s\u202f]*000 XP to next/)).toBeInTheDocument();
    expect(screen.getByText('2/4')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Active XP milestone progress' })).toHaveAttribute('aria-valuenow', '20');
  });

  it('marks all milestones reached at the top threshold', () => {
    renderStatsPanel({ ...character, activeXp: 250_000 });

    expect(screen.getByText(/250[,.\s\u202f]*000 XP · ALL MILESTONES/)).toBeInTheDocument();
    expect(screen.getByText('4/4')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Active XP milestone progress' })).toHaveAttribute('aria-valuenow', '100');
  });

  it('treats legacy characters without activeXp as zero', () => {
    renderStatsPanel(character);

    expect(screen.getByText(/0 \/ 10[,.\s\u202f]*000 XP/)).toBeInTheDocument();
    expect(screen.getByText(/10[,.\s\u202f]*000 XP to next/)).toBeInTheDocument();
    expect(screen.getByText('0/4')).toBeInTheDocument();
  });

  it('sanitizes invalid activeXp values', () => {
    renderStatsPanel({ ...character, activeXp: -500 });

    expect(screen.getByText(/0 \/ 10[,.\s\u202f]*000 XP/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Active XP milestone progress' })).toHaveAttribute('aria-valuenow', '0');
  });

  it('lists all four milestone rewards with their unlocked state', () => {
    const { container } = renderStatsPanel({ ...character, activeXp: 100_000 });
    const ladder = screen.getByTestId('active-xp-milestone-rewards');

    expect(ladder.querySelectorAll('[data-unlocked="true"]')).toHaveLength(3);
    expect(ladder.querySelectorAll('[data-unlocked="false"]')).toHaveLength(1);
    expect(container.textContent).toContain('Fighter');
    expect(container.textContent).toContain('Warrior');
    expect(container.textContent).toContain('Champion');
    expect(container.textContent).toContain('Legend');
  });

  it('shows the active XP synergy bonus toward idle gains before all milestones are reached', () => {
    renderStatsPanel({ ...character, activeXp: 50_000 });

    expect(screen.getByText('+25% IDLE SYNERGY')).toBeInTheDocument();
  });
});

describe('CharacterDisplay — active XP wiring', () => {
  it('passes the character active/idle XP split to ExperienceBar and milestones to StatsPanel', () => {
    render(
      <CharacterDisplay
        character={{ ...character, activeXp: 15_000 }}
        effectiveCharacter={{ ...character, activeXp: 15_000 }}
        pveMode={false}
        xpBarAnimating={false}
        showXpGain={false}
        lastXpGain={null}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    expect(screen.getByRole('img', { name: /active XP 15[,\s\u202f]000 of 15[,\s\u202f]000 \(100%\), idle XP 0/i })).toBeInTheDocument();
    expect(screen.getByText(/15[,.\s\u202f]*000 \/ 50[,.\s\u202f]*000 XP/)).toBeInTheDocument();
    expect(screen.getByText('1/4')).toBeInTheDocument();
  });

  it('displays the highest unlocked active XP title and emote on the character card', () => {
    render(
      <CharacterDisplay
        character={{ ...character, activeXp: 250_000 }}
        effectiveCharacter={{ ...character, activeXp: 250_000 }}
        pveMode={false}
        xpBarAnimating={false}
        showXpGain={false}
        lastXpGain={null}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    const badge = screen.getByTestId('active-xp-title');
    expect(badge).toHaveTextContent('Legend');
    expect(badge).toHaveTextContent('🏆');
    expect(badge).toHaveAttribute('data-reward-type', 'emote');
  });

  it('omits the active XP title badge when no milestone is reached', () => {
    render(
      <CharacterDisplay
        character={character}
        effectiveCharacter={character}
        pveMode={false}
        xpBarAnimating={false}
        showXpGain={false}
        lastXpGain={null}
        statOptions={statOptions}
        idle={idle}
      />,
    );

    expect(screen.queryByTestId('active-xp-title')).toBeNull();
  });
});
