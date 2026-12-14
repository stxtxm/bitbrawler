import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { CombatView } from '../../components/CombatView';
import { Character } from '../../types/Character';
import * as combatUtils from '../../utils/combatUtils';
import * as combatLogUtils from '../../utils/combatLogUtils';
import * as xpUtils from '../../utils/xpUtils';
import { ParticleSystem, type ParticleType } from '../../utils/particleSystem';
import { SPRITE_ATTACK_IMPACT_MS } from '../../components/sprite/SpriteCanvas';
import { GAME_RULES } from '../../config/gameRules';
import { getPveXpModifier } from '../../utils/biomeSurge';
import { getActiveWinXpMultiplier } from '../../utils/activeBonusUtils';
import { buildActivePerformance, calculateActiveXp } from '../../dualXP/system';

describe('CombatView Interface', () => {
    const mountedContainers = new Map<ParticleSystem, HTMLElement>();

    beforeEach(() => {
        vi.clearAllMocks();
        mountedContainers.clear();
        vi.spyOn(ParticleSystem.prototype, 'mount').mockImplementation(function (this: ParticleSystem, container: HTMLElement) {
            mountedContainers.set(this, container);
        });
        vi.spyOn(ParticleSystem.prototype, 'emit').mockImplementation(function (this: ParticleSystem, type: ParticleType, _x: number, _y: number, _count?: number, value?: number) {
            const container = mountedContainers.get(this);
            if (!container) return;

            const particle = document.createElement('span');
            particle.className = `particle particle-${type}`;
            particle.textContent = type === 'damage' ? String(value) : type === 'miss' ? 'MISS' : type;
            container.appendChild(particle);
        });
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    const player: Character = {
        name: 'Hero',
        level: 5,
        hp: 100, maxHp: 100,
        strength: 10, vitality: 10, dexterity: 10, luck: 10, intelligence: 10, focus: 10,
        experience: 0, wins: 0, losses: 0, fightsLeft: 5, lastFightReset: 0,
        fightHistory: [
            { date: Date.now(), opponentName: 'Foe', won: true },
            { date: Date.now(), opponentName: 'Foe', won: true },
            { date: Date.now(), opponentName: 'Foe', won: true },
        ],
        gender: 'male', seed: 'abc'
    };

    const opponent: Character = {
        ...player,
        name: 'Villain',
        seed: 'def'
    };

    it('should render correct match type and opponent name only', () => {
        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        expect(screen.getByText('BALANCED MATCH')).toBeInTheDocument();
        expect(screen.getAllByText('Villain').length).toBeGreaterThan(0);
        expect(screen.queryByText('Hero')).toBeNull();
    });

    it('should transition to combat phase after intro and vs splash', async () => {
        vi.useFakeTimers();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="similar"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });

        const logs = document.querySelector('.combat-log');
        expect(logs).toBeInTheDocument();

        vi.useRealTimers();
    });

    it('forwards boss phase patterns to the combat engine only for boss fights', () => {
        vi.useFakeTimers();
        const simulateSpy = vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero wins'],
            timeline: [{ attackerHp: 100, defenderHp: 0 }]
        });

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="boss"
                bossPatterns
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(1200); });

        expect(simulateSpy).toHaveBeenCalledWith(player, opponent, { bossPatterns: true });

        vi.useRealTimers();
    });

    it('should apply action and reaction classes during combat', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero lands a critical hit!'],
            timeline: [{ attackerHp: 100, defenderHp: 80 }]
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'crit'
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1500); });
        // The hit feedback is held until the sprite's impact frame.
        act(() => { vi.advanceTimersByTime(1000); });

        const combatAction = container.querySelector('.combat-action.action-crit');
        expect(combatAction).not.toBeNull();

        const playerSide = container.querySelector('.fighter-side.left.action-crit');
        const opponentSide = container.querySelector('.fighter-side.right.react-crit');

        expect(playerSide).not.toBeNull();
        expect(opponentSide).not.toBeNull();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should skip reaction class on miss actions', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'defender',
            rounds: 1,
            details: ['Villain missed the attack!'],
            timeline: [{ attackerHp: 100, defenderHp: 100 }]
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'opponent',
            type: 'miss'
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1500); });
        // The hit feedback is held until the sprite's impact frame.
        act(() => { vi.advanceTimersByTime(1000); });

        const combatAction = container.querySelector('.combat-action.action-miss');
        expect(combatAction).not.toBeNull();

        const opponentSide = container.querySelector('.fighter-side.right.action-miss');
        const playerReact = container.querySelector('.fighter-side.left.react-miss');
        expect(opponentSide).not.toBeNull();
        expect(playerReact).toBeNull();
    });

    it('should emit damage particles on the target side layer', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Villain for 12 DMG'],
            timeline: [{ attackerHp: 100, defenderHp: 88 }]
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit'
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1500); });
        // The hit feedback is held until the sprite's impact frame.
        act(() => { vi.advanceTimersByTime(1000); });

        const leftLayer = container.querySelector('.particle-layer.left');
        const rightLayer = container.querySelector('.particle-layer.right');

        expect(leftLayer?.querySelector('.particle-damage')).toBeNull();
        expect(rightLayer?.querySelector('.particle-damage')?.textContent).toBe('12');
    });

    it('holds hit feedback until the attack reaches its impact frame', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Villain for 12 DMG'],
            timeline: [{ attackerHp: 100, defenderHp: 88 }]
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit'
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1500); });
        // Enter the combat phase, then wait for the first round tick. The
        // attacker must still be winding up at this point.
        act(() => { vi.advanceTimersByTime(520); });

        const rightLayer = container.querySelector('.particle-layer.right');
        expect(rightLayer?.querySelector('.particle-damage')).toBeNull();
        expect(container.querySelector('.fighter-side.right.react-hit')).toBeNull();

        act(() => { vi.advanceTimersByTime(SPRITE_ATTACK_IMPACT_MS - 1); });
        expect(rightLayer?.querySelector('.particle-damage')).toBeNull();

        // …the damage number and the target reaction only appear on impact.
        act(() => { vi.advanceTimersByTime(2); });
        expect(rightLayer?.querySelector('.particle-damage')?.textContent).toBe('12');
        expect(container.querySelector('.fighter-side.right.react-hit')).not.toBeNull();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should emit miss particles on the target side layer', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'defender',
            rounds: 1,
            details: ['Villain missed the attack!'],
            timeline: [{ attackerHp: 100, defenderHp: 100 }]
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'opponent',
            type: 'miss'
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1500); });
        // The hit feedback is held until the sprite's impact frame.
        act(() => { vi.advanceTimersByTime(1000); });

        const leftLayer = container.querySelector('.particle-layer.left');
        const rightLayer = container.querySelector('.particle-layer.right');

        expect(leftLayer?.querySelector('.particle-miss')?.textContent).toBe('MISS');
        expect(rightLayer?.querySelector('.particle-miss')).toBeNull();
    });

    it('should show XP gained in result view', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Villain'],
            timeline: [{ attackerHp: 100, defenderHp: 90 }]
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(132);

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.getByText('+132 XP')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('adds the active XP performance bonuses and reports the total on complete', async () => {
        vi.useFakeTimers();

        const result = {
            winner: 'attacker' as const,
            rounds: 1,
            details: ['Hero hits Villain'],
            timeline: [{ attackerHp: 100, defenderHp: 0 }],
            events: [{
                round: 1,
                side: 'attacker' as const,
                kind: 'hit' as const,
                damage: 100,
                crit: false,
                magic: false,
                superEffective: false,
                counter: false,
                affinityMultiplier: 1,
                attackerHp: 100,
                defenderHp: 0,
                message: 'Round 1: Hero hit 100 DMG',
            }],
        };
        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue(result);
        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(100);

        const onComplete = vi.fn();
        const freshPlayer = { ...player, fightHistory: [] };

        render(
            <CombatView
                player={freshPlayer}
                opponent={opponent}
                matchType="balanced"
                onComplete={onComplete}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        const expected = calculateActiveXp({
            baseXp: Math.floor(100 * getActiveWinXpMultiplier(freshPlayer, true)),
            streak: 0,
            performance: buildActivePerformance(result, freshPlayer, opponent),
        });

        expect(expected.bonuses.length).toBeGreaterThan(0);
        expect(screen.getByText(`+${expected.totalXp} XP`)).toBeInTheDocument();
        expect(screen.getByText(/DAMAGE \+/)).toBeInTheDocument();
        expect(screen.getByText(/SURVIVAL \+/)).toBeInTheDocument();
        expect(screen.getByText(/SPEED \+/)).toBeInTheDocument();

        await act(async () => {
            fireEvent.click(screen.getByText('CONTINUE'));
        });

        expect(onComplete).toHaveBeenCalledWith(true, expected.totalXp, undefined);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('applies the PvE XP modifier and shows the Codex line after a Field Ops fight', async () => {
        vi.useFakeTimers();
        const fixedNow = new Date('2026-09-11T17:00:00Z');
        vi.setSystemTime(fixedNow);

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Goblin'],
            timeline: [{ attackerHp: 100, defenderHp: 0 }]
        });
        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(100);

        const onComplete = vi.fn();

        render(
            <CombatView
                player={{ ...player, monsterKills: { goblin: 3 } }}
                opponent={opponent}
                matchType="pve"
                monsterId="goblin"
                onComplete={onComplete}
                onClose={vi.fn()}
            />
        );

        expect(screen.queryByText(/CODEX/)).toBeNull();

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        const expectedXp = Math.floor(
            100 * getActiveWinXpMultiplier(player, true, fixedNow.getTime()) * getPveXpModifier('goblin', fixedNow)
        );
        expect(expectedXp).toBeGreaterThanOrEqual(100 * GAME_RULES.PVE.XP_MODIFIER);
        expect(screen.getByText(`+${expectedXp} XP`)).toBeInTheDocument();
        expect(screen.getByText('CODEX — Goblin 4/25 ✦')).toBeInTheDocument();

        await act(async () => {
            fireEvent.click(screen.getByText('CONTINUE'));
        });

        expect(onComplete).toHaveBeenCalledWith(true, expectedXp, undefined);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('shows the Codex line from the stored kill count after a Field Ops defeat', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'defender',
            rounds: 1,
            details: ['Goblin hits Hero'],
            timeline: [{ attackerHp: 0, defenderHp: 80 }]
        });

        render(
            <CombatView
                player={{ ...player, monsterKills: { goblin: 12 } }}
                opponent={opponent}
                matchType="pve"
                monsterId="goblin"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.getByText('CODEX — Goblin 12/25 ✦')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('caps the Codex line at the 25-kill milestone', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Goblin'],
            timeline: [{ attackerHp: 100, defenderHp: 0 }]
        });

        render(
            <CombatView
                player={{ ...player, monsterKills: { goblin: 30 } }}
                opponent={opponent}
                matchType="pve"
                monsterId="goblin"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.getByText('CODEX — Goblin 25/25 ✦')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('does not show a Codex line for a boss fight', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits VOID TITAN'],
            timeline: [{ attackerHp: 100, defenderHp: 0 }]
        });

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="boss"
                monsterId="void_titan"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.queryByText(/CODEX/)).toBeNull();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('keeps PvP XP and result layout unchanged', async () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Villain'],
            timeline: [{ attackerHp: 100, defenderHp: 0 }]
        });
        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(100);

        const onComplete = vi.fn();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={onComplete}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.getByText('+100 XP')).toBeInTheDocument();
        expect(screen.queryByText(/CODEX/)).toBeNull();

        await act(async () => {
            fireEvent.click(screen.getByText('CONTINUE'));
        });

        expect(onComplete).toHaveBeenCalledWith(true, 100, undefined);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('shows boss consolation XP while under the daily cap', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'defender',
            rounds: 1,
            details: ['Villain hits Hero'],
            timeline: [{ attackerHp: 0, defenderHp: 90 }]
        });

        const now = Date.now();
        const bossPlayer: Character = {
            ...player,
            bossProgress: {
                bossId: 'void_titan',
                attacksLeft: 3,
                lastAttackReset: now,
                bossHp: 100,
                bossMaxHp: 100,
                bossLevel: 7,
                totalKills: 0,
                firstEncounterAt: now,
                pityStacks: 0,
                consolationCount: (GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_CAP ?? GAME_RULES.BOSS.CONSOLATION_CAP) - 1,
                totalDamageDealt: 0,
            },
        };

        render(
            <CombatView
                player={bossPlayer}
                opponent={opponent}
                matchType="boss"
                monsterId="void_titan"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.queryByText('BOSS REMAINS')).toBeNull();
        expect(screen.getByText(`+${GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_XP} XP`)).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('reports no boss consolation XP once the daily cap is reached', async () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'defender',
            rounds: 1,
            details: ['Villain hits Hero'],
            timeline: [{ attackerHp: 0, defenderHp: 90 }]
        });

        const now = Date.now();
        const cappedPlayer: Character = {
            ...player,
            bossProgress: {
                bossId: 'void_titan',
                attacksLeft: 1,
                lastAttackReset: now,
                bossHp: 100,
                bossMaxHp: 100,
                bossLevel: 7,
                totalKills: 0,
                firstEncounterAt: now,
                pityStacks: 0,
                consolationCount: GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_CAP,
                totalDamageDealt: 0,
            },
        };

        const onComplete = vi.fn();

        render(
            <CombatView
                player={cappedPlayer}
                opponent={opponent}
                matchType="boss"
                monsterId="void_titan"
                onComplete={onComplete}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.getByText('BOSS REMAINS')).toBeInTheDocument();
        expect(screen.queryByText(`+${GAME_RULES.BOSS_TIERS.void_titan.CONSOLATION_XP} XP`)).toBeNull();

        await act(async () => {
            fireEvent.click(screen.getByText('CONTINUE'));
        });

        expect(onComplete).toHaveBeenCalledWith(false, 0, 90);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('doubles the XP of the first three daily victories and reports it on complete', async () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Villain'],
            timeline: [{ attackerHp: 100, defenderHp: 90 }]
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(50);

        const onComplete = vi.fn();

        render(
            <CombatView
                player={{ ...player, fightHistory: [] }}
                opponent={opponent}
                matchType="balanced"
                onComplete={onComplete}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(3000); });

        expect(screen.getByText('+100 XP')).toBeInTheDocument();

        await act(async () => {
            fireEvent.click(screen.getByText('CONTINUE'));
        });

        expect(onComplete).toHaveBeenCalledWith(true, 100, undefined);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should force-finish the fight when hard timeout is exceeded', () => {
        vi.useFakeTimers();

        // Mock simulateCombat with enough rounds to prevent early auto-completion
        const rounds = 200;
        const details = Array.from({ length: rounds }, (_, i) => `Round ${i + 1}: Hero hits Villain for ${5 + i} DMG`);
        const timeline = Array.from({ length: rounds }, (_, i) => ({
            attackerHp: Math.max(100 - i * 2, 10),
            defenderHp: Math.max(100 - i * 3, 5),
        }));

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds,
            details,
            timeline,
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(75);

        const onComplete = vi.fn();
        const onClose = vi.fn();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={onComplete}
                onClose={onClose}
            />
        );

        // Advance past intro / vs splash into combat
        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(2000); });

        // The combat animation is playing - now advance far beyond the hard timeout
        // (fightHardTimeoutMs = 45000, we've already used ~4.5s)
        act(() => { vi.advanceTimersByTime(61000); });

        // After the hard timeout, the fight should have been force-finished
        // The result phase should show XP
        expect(screen.getByText('+75 XP')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should fire hard timeout from mount time, not reset on phase transitions', () => {
        vi.useFakeTimers();

        // Many rounds so combat does NOT auto-finish before the hard timeout
        const rounds = 200;
        const details = Array.from({ length: rounds }, (_, i) => `Hero hits Villain for ${5 + i} DMG`);
        const timeline = Array.from({ length: rounds }, (_, i) => ({
            attackerHp: Math.max(100 - i * 2, 10),
            defenderHp: Math.max(100 - i * 3, 5),
        }));

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds,
            details,
            timeline,
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(50);

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Advance through intro (2000ms) and vs (1400ms) = ~3400ms total, now in combat
        act(() => { vi.advanceTimersByTime(3500); });

        // Advance 57000ms more during combat.
        // Total elapsed from mount: 3500 + 57000 = 60500ms.
        //
        // With the FIX (mount-level timeout fires at 60000ms):
        //   We are at 60500ms, 500ms AFTER the timeout → result should be visible.
        //
        // With the BUG (timeout resets on each phase change):
        //   Timeout was reset at combat start (3500ms from mount).
        //   It would fire at 3500 + 60000 = 63500ms.
        //   We are at 60500ms, 3000ms BEFORE the timeout → result should NOT be visible.
        act(() => { vi.advanceTimersByTime(57000); });

        // The hard timeout (mount-level) should have fired, force-finishing the fight
        expect(screen.getByText('+50 XP')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should force-finish via wall-clock watchdog when round interval exceeds hard timeout', () => {
        vi.useFakeTimers();

        // Many rounds so combat does NOT auto-finish before the hard timeout
        const rounds = 200;
        const details = Array.from({ length: rounds }, (_, i) => `Round ${i + 1}: Hero hits Villain for ${5 + i} DMG`);
        const timeline = Array.from({ length: rounds }, (_, i) => ({
            attackerHp: Math.max(100 - i * 2, 10),
            defenderHp: Math.max(100 - i * 3, 5),
        }));

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds,
            details,
            timeline,
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(88);

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Advance through intro (2000ms) and vs (1400ms) = ~3400ms, now in combat
        act(() => { vi.advanceTimersByTime(3500); });

        // The round interval has started (520ms per tick). Advance time so total
        // elapsed from mount exceeds fightHardTimeoutMs (45000ms).
        // 3500 + 42000 = 45500ms — past the 45000ms hard timeout.
        act(() => { vi.advanceTimersByTime(42000); });

        // The wall-clock watchdog inside the round interval should have detected
        // elapsed >= fightHardTimeoutMs and force-finished to result phase.
        expect(screen.getByText('+88 XP')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should force-finish via watchdog interval when post-round result delay exceeds hard timeout', () => {
        vi.useFakeTimers();

        // 79 rounds: 79 * 520ms = 41080ms of combat animation.
        // Rounds finish at ~44580ms from mount (3500ms intro+vs + 41080ms).
        // The 1200ms result transition setTimeout would fire at ~45780ms.
        // The watchdog interval fires at 45000ms and force-finishes BEFORE
        // the 1200ms result transition. This tests the watchdog catching
        // the case where the result transition is delayed (background tab).
        const rounds = 79;
        const details = Array.from({ length: rounds }, (_, i) => `Round ${i + 1}: Hero hits Villain for ${5 + i} DMG`);
        const timeline = Array.from({ length: rounds + 1 }, (_, i) => ({
            attackerHp: Math.max(100 - i, 10),
            defenderHp: Math.max(100 - i * 2, 5),
        }));

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds,
            details,
            timeline,
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(77);

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Advance through intro (2500ms to cover intro timer 2000ms + buffer)
        act(() => { vi.advanceTimersByTime(2500); });
        // Advance through vs (2000ms to cover vs timer 900ms + nested 500ms)
        act(() => { vi.advanceTimersByTime(2000); });
        // Advance 42000ms more. Total elapsed from mount: 2500 + 2000 + 42000 = 46500ms.
        // At 45000ms, the watchdog interval fires, detects elapsed >= 45000,
        // and force-finishes to result phase BEFORE the 1200ms result
        // transition would fire (at ~45780ms).
        act(() => { vi.advanceTimersByTime(42000); });

        // The watchdog interval should have caught the timeout
        expect(screen.getByText('+77 XP')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should clean up watchdog timers when fight completes naturally before hard timeout', () => {
        vi.useFakeTimers();

        // Few rounds so fight completes well before the 45s hard timeout
        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 3,
            details: [
                'Round 1: Hero hits Villain for 10 DMG',
                'Round 2: Hero hits Villain for 12 DMG',
                'Round 3: Hero wins!',
            ],
            timeline: [
                { attackerHp: 100, defenderHp: 100 },
                { attackerHp: 100, defenderHp: 90 },
                { attackerHp: 100, defenderHp: 78 },
                { attackerHp: 100, defenderHp: 0 },
            ],
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(55);

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Advance step by step through each phase to let React re-render
        act(() => { vi.advanceTimersByTime(2500); }); // intro fires → phase='vs'
        act(() => { vi.advanceTimersByTime(2000); }); // vs fires → phase='combat'
        act(() => { vi.advanceTimersByTime(5000); }); // 3 rounds (1560ms) + result delay (1200ms)

        // Result should be visible (fight completed normally)
        expect(screen.getByText('+55 XP')).toBeInTheDocument();

        // Advance far past the hard timeout — no crash or double-result should occur
        // The watchdog should have been cleaned up when result phase was reached
        act(() => { vi.advanceTimersByTime(50000); });

        // Still showing result (phase didn't change back, no console errors)
        expect(screen.getByText('+55 XP')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    // ─── Phase 1: Round counter & Progress bar ────────────

    it('should display round counter during combat phase', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 5,
            details: Array.from({ length: 5 }, (_, i) => `Round ${i + 1}: Hero hits Villain`),
            timeline: Array.from({ length: 5 }, (_, i) => ({
                attackerHp: Math.max(100 - i * 20, 20),
                defenderHp: Math.max(100 - i * 25, 0),
            })),
        });

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1500); });
        // The hit feedback is held until the sprite's impact frame.
        act(() => { vi.advanceTimersByTime(1000); });

        const roundCounter = document.querySelector('.round-counter');
        expect(roundCounter).not.toBeNull();
        expect(roundCounter?.textContent).toMatch(/ROUND/i);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should render combat progress bar with correct width', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 10,
            details: Array.from({ length: 10 }, (_, i) => `Round ${i + 1}: Hero hits Villain`),
            timeline: Array.from({ length: 10 }, (_, i) => ({
                attackerHp: Math.max(100 - i * 10, 10),
                defenderHp: Math.max(100 - i * 12, 0),
            })),
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1500); });
        // The hit feedback is held until the sprite's impact frame.
        act(() => { vi.advanceTimersByTime(1000); });

        const progressFill = container.querySelector('.combat-progress-fill') as HTMLElement;
        expect(progressFill).not.toBeNull();
        const width = progressFill?.style.width;
        expect(width).toBeTruthy();
        expect(parseFloat(width || '0')).toBeGreaterThan(0);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    // ─── Phase 2: Auto-resolve warning at 30s ────────────

    it('should not show auto-resolve warning before 30s of combat', () => {
        vi.useFakeTimers();

        const rounds = 200;
        const details = Array.from({ length: rounds }, (_, i) => `Round ${i + 1}: Hero hits Villain for ${5 + i} DMG`);
        const timeline = Array.from({ length: rounds }, (_, i) => ({
            attackerHp: Math.max(100 - i * 2, 10),
            defenderHp: Math.max(100 - i * 3, 5),
        }));

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds,
            details,
            timeline,
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Step through phases gradually so React commits state at each step
        act(() => { vi.advanceTimersByTime(2000); }); // intro fires → phase='vs'
        act(() => { vi.advanceTimersByTime(1000); }); // vs timer fires at ~900ms into vs
        act(() => { vi.advanceTimersByTime(1000); }); // entrance timer → phase='combat'
        act(() => { vi.advanceTimersByTime(5000); }); // 5s into combat, before 30s warning

        expect(container.querySelector('.auto-resolve-banner')).toBeNull();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('should show auto-resolve warning after 30s of combat', () => {
        vi.useFakeTimers();

        const rounds = 200;
        const details = Array.from({ length: rounds }, (_, i) => `Round ${i + 1}: Hero hits Villain for ${5 + i} DMG`);
        const timeline = Array.from({ length: rounds }, (_, i) => ({
            attackerHp: Math.max(100 - i * 2, 10),
            defenderHp: Math.max(100 - i * 3, 5),
        }));

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'defender',
            rounds,
            details,
            timeline,
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Step through phases gradually
        act(() => { vi.advanceTimersByTime(2000); }); // intro fires → phase='vs'
        act(() => { vi.advanceTimersByTime(1000); }); // vs timer fires → fighterEntrance + nested timer
        act(() => { vi.advanceTimersByTime(1000); }); // nested timer → phase='combat'
        // Now combat phase auto-resolve timer is set at current time (~4000ms) for 30000ms
        act(() => { vi.advanceTimersByTime(30000); }); // auto-resolve fires at ~34000ms (4000+30000)

        const banner = container.querySelector('.auto-resolve-banner') as HTMLElement;
        expect(banner).not.toBeNull();

        // Hard timeout at 45000ms hasn't fired yet ✓

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    // ─── Phase 3: Combo Ring ──────────────────────────

    it('should show combo ring when comboCount >= 2', () => {
        vi.useFakeTimers();

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                comboCount={3}
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        const comboRing = container.querySelector('.combo-ring');
        expect(comboRing).not.toBeNull();
        expect(comboRing?.textContent).toContain('3');
        expect(comboRing?.textContent).toContain('COMBO');

        vi.useRealTimers();
    });

    it('should not show combo ring when comboCount < 2', () => {
        vi.useFakeTimers();

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                comboCount={1}
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        expect(container.querySelector('.combo-ring')).toBeNull();

        vi.useRealTimers();
    });

    it('should apply correct combo size class for count 3', () => {
        vi.useFakeTimers();

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                comboCount={3}
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        const comboRing = container.querySelector('.combo-ring');
        expect(comboRing).not.toBeNull();
        expect(comboRing?.classList.contains('combo-medium')).toBe(true);
        expect(comboRing?.classList.contains('combo-small')).toBe(false);
        expect(comboRing?.classList.contains('combo-large')).toBe(false);

        vi.useRealTimers();
    });

    it('should apply combo-large class for count 5+', () => {
        vi.useFakeTimers();

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                comboCount={7}
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        const comboRing = container.querySelector('.combo-ring');
        expect(comboRing).not.toBeNull();
        expect(comboRing?.classList.contains('combo-large')).toBe(true);

        vi.useRealTimers();
    });

    it('should emit combo particles on vs transition when combo active', () => {
        vi.useFakeTimers();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                comboCount={3}
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Advance past intro (2000ms) + VS timer (900ms) to trigger particle emission
        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(1000); });

        // Combo emit should have been called with 'combo' type
        const emitSpy = vi.mocked(ParticleSystem.prototype.emit);
        const comboEmitCalls = emitSpy.mock.calls.filter(([type]) => type === 'combo');
        expect(comboEmitCalls.length).toBeGreaterThanOrEqual(2);

        vi.useRealTimers();
    });

    it('should show combo ring in PvE intro when comboCount >= 2', () => {
        vi.useFakeTimers();

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="pve"
                monsterId="goblin"
                comboCount={2}
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        const comboRing = container.querySelector('.combo-ring');
        expect(comboRing).not.toBeNull();
        expect(comboRing?.classList.contains('combo-small')).toBe(true);

        vi.useRealTimers();
    });

    it('should skip to result phase when auto-resolve is clicked', () => {
        vi.useFakeTimers();

        const rounds = 200;
        const details = Array.from({ length: rounds }, (_, i) => `Round ${i + 1}: Hero hits Villain for ${5 + i} DMG`);
        const timeline = Array.from({ length: rounds }, (_, i) => ({
            attackerHp: Math.max(100 - i * 2, 10),
            defenderHp: Math.max(100 - i * 3, 5),
        }));

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds,
            details,
            timeline,
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(75);

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2000); }); // intro fires → phase='vs'
        act(() => { vi.advanceTimersByTime(1000); }); // vs timer fires
        act(() => { vi.advanceTimersByTime(1000); }); // phase='combat'
        act(() => { vi.advanceTimersByTime(30000); }); // auto-resolve fires

        const autoResolveBtn = container.querySelector('.auto-resolve-btn') as HTMLElement;
        expect(autoResolveBtn).not.toBeNull();

        act(() => {
            fireEvent.click(autoResolveBtn);
        });

        // After auto-resolve, the result phase should show XP
        expect(screen.getByText('+75 XP')).toBeInTheDocument();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('does NOT render the matchmaking stage during vs/combat phases (phase guard regression)', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 2,
            details: ['Hero hits Villain for 12 DMG', 'Hero lands a critical hit!'],
            timeline: [
                { attackerHp: 100, defenderHp: 88 },
                { attackerHp: 92, defenderHp: 70 },
                { attackerHp: 84, defenderHp: 0 },
            ],
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'hit',
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Intro phase: the matchmaking stage is legitimate here.
        act(() => { vi.advanceTimersByTime(1000); });
        expect(container.querySelector('.matchmaking-stage')).not.toBeNull();

        // Phase = 'vs': matchmaking stage must be unmounted.
        act(() => { vi.advanceTimersByTime(1000); });
        act(() => { vi.advanceTimersByTime(1000); });
        expect(container.querySelector('.combat-vs')).not.toBeNull();

        // Phase = 'combat': still no leftover matchmaking stage.
        act(() => { vi.advanceTimersByTime(1000); });
        expect(container.querySelector('.combat-action')).not.toBeNull();

        expect(container.querySelector('.matchmaking-stage')).toBeNull();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('does NOT render the matchmaking stage in boss intro (precedence regression)', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 2,
            details: ['Hero hits VOID TITAN for 12 DMG', 'Hero lands a critical hit!'],
            timeline: [
                { attackerHp: 100, defenderHp: 4900 },
                { attackerHp: 92, defenderHp: 4800 },
                { attackerHp: 84, defenderHp: 4700 },
            ],
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'crit',
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="boss"
                monsterId="void_titan"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { vi.advanceTimersByTime(1000); });
        act(() => { vi.advanceTimersByTime(1000); });
        act(() => { vi.advanceTimersByTime(500); });

        expect(container.querySelector('.combat-modal')).not.toBeNull();
        expect(container.querySelector('.matchmaking-stage')).toBeNull();

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('renders the scene background ONLY inside combat phases, not the whole dialog', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 2,
            details: ['Hero hits VOID TITAN for 12 DMG', 'Hero lands a critical hit!'],
            timeline: [
                { attackerHp: 100, defenderHp: 4900 },
                { attackerHp: 92, defenderHp: 4800 },
                { attackerHp: 84, defenderHp: 4700 },
            ],
        });

        vi.spyOn(combatLogUtils, 'parseCombatDetail').mockReturnValue({
            actor: 'player',
            type: 'crit',
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="boss"
                monsterId="void_titan"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // Intro dialog stays clean — the volcanic scene must NOT fill the whole dialog.
        expect(container.querySelector('.scene-bg-root')).toBeNull();
        expect(container.querySelector('.scene-bg-tag')).toBeNull();

        // Advance into the actual combat phases (vs/combat).
        act(() => { vi.advanceTimersByTime(3000); });
        act(() => { vi.advanceTimersByTime(3000); });
        act(() => { vi.advanceTimersByTime(2000); });

        // The scene is the background of the TOP COMBAT CONTAINER
        // (.combat-fighters — where the fight takes place), not the dialog
        // nor the whole .combat-action (log area stays clean).
        expect(container.querySelector('.boss-modal > .scene-bg-root')).toBeNull();
        expect(container.querySelector('.combat-vs > .scene-bg-root')).toBeNull();
        expect(container.querySelector('.combat-action > .scene-bg-root')).toBeNull();
        const fighters = container.querySelector('.combat-action > .combat-fighters');
        expect(fighters?.querySelector(':scope > .scene-bg-root')).not.toBeNull();
        // No corner badge — it used to mask the fight.
        expect(fighters?.querySelector(':scope > .scene-bg-tag')).toBeNull();
        // …and nowhere else in the dialog.
        expect(container.querySelectorAll('.scene-bg-root').length).toBe(1);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('mirrors the PvP opponent so it faces the player (weapon in the other hand)', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits Villain for 12 DMG'],
            timeline: [{ attackerHp: 100, defenderHp: 88 }]
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        // VS splash: the player faces right, the opponent is mirrored to face them.
        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(500); });
        expect(container.querySelector('.vs-fighter.vs-left canvas')?.getAttribute('data-flip')).toBe('off');
        expect(container.querySelector('.vs-fighter.vs-right canvas')?.getAttribute('data-flip')).toBe('on');

        // Fight scene: same rule on both fighters.
        act(() => { vi.advanceTimersByTime(1000); });
        act(() => { vi.advanceTimersByTime(600); });
        expect(container.querySelector('.fighter-side.left canvas')?.getAttribute('data-flip')).toBe('off');
        expect(container.querySelector('.fighter-side.right canvas')?.getAttribute('data-flip')).toBe('on');

        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('leaves the PvE monster unmirrored', () => {
        vi.useFakeTimers();

        vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
            winner: 'attacker',
            rounds: 1,
            details: ['Hero hits goblin for 12 DMG'],
            timeline: [{ attackerHp: 100, defenderHp: 88 }]
        });

        const { container } = render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="pve"
                monsterId="goblin"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(2500); });
        act(() => { vi.advanceTimersByTime(500); });
        act(() => { vi.advanceTimersByTime(1000); });
        act(() => { vi.advanceTimersByTime(600); });

        // The monster has its own artwork: nothing on the PvE side may be flipped.
        expect(container.querySelector('.fighter-side.right canvas[data-flip="on"]')).toBeNull();
        expect(container.querySelectorAll('canvas[data-flip="on"]').length).toBe(0);

        vi.useRealTimers();
        vi.restoreAllMocks();
    });
});
