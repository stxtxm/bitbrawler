import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { CombatView } from '../../components/CombatView';
import { Character } from '../../types/Character';
import * as combatUtils from '../../utils/combatUtils';
import * as xpUtils from '../../utils/xpUtils';
import { ParticleSystem, type ParticleType } from '../../utils/particleSystem';
import { GAME_RULES } from '../../config/gameRules';

const mocks = vi.hoisted(() => ({ addEssence: vi.fn() }));

vi.mock('../../context/GameContext', () => ({
    useGame: () => ({ addEssence: mocks.addEssence }),
}));

const { ESSENCE_REWARD, VISIBLE_MS } = GAME_RULES.GOLDEN_WISP;

const player: Character = {
    id: 'wisp-combat-char',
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
    gender: 'male', seed: 'abc',
};

const opponent: Character = {
    ...player,
    id: 'wisp-combat-opponent',
    name: 'Villain',
    seed: 'def',
};

function mockLongFight(): void {
    const rounds = 30;
    vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
        winner: 'attacker',
        rounds,
        details: Array.from({ length: rounds }, (_, i) => `Round ${i + 1}: Hero hits Villain for ${5 + i} DMG`),
        timeline: Array.from({ length: rounds + 1 }, (_, i) => ({
            attackerHp: Math.max(100 - i, 10),
            defenderHp: Math.max(100 - i * 2, 5),
        })),
    });
}

function mockShortFight(): void {
    vi.spyOn(combatUtils, 'simulateCombat').mockReturnValue({
        winner: 'attacker',
        rounds: 1,
        details: ['Hero hits Villain for 12 DMG'],
        timeline: [{ attackerHp: 100, defenderHp: 88 }],
    });
}

function advanceToCombat(): void {
    act(() => { vi.advanceTimersByTime(2500); });
    act(() => { vi.advanceTimersByTime(1500); });
}

describe('CombatView Golden Wisp', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
        vi.useFakeTimers();
        mocks.addEssence.mockResolvedValue(null);
        vi.spyOn(ParticleSystem.prototype, 'mount').mockImplementation(() => undefined);
        vi.spyOn(ParticleSystem.prototype, 'emit').mockImplementation(() => undefined);
        vi.spyOn(Math, 'random').mockReturnValue(0);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        localStorage.clear();
    });

    it('affiche le Golden Wisp à l’entrée en phase combat', () => {
        mockLongFight();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        act(() => { vi.advanceTimersByTime(1000); });
        expect(screen.queryByTestId('golden-wisp')).toBeNull();

        advanceToCombat();
        expect(screen.getByTestId('golden-wisp')).toBeInTheDocument();
    });

    it('crédite l’essence et émet les particules au tap', () => {
        mockLongFight();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        advanceToCombat();
        act(() => { fireEvent.click(screen.getByTestId('golden-wisp')); });

        expect(mocks.addEssence).toHaveBeenCalledWith(ESSENCE_REWARD);
        const emitSpy = vi.mocked(ParticleSystem.prototype.emit);
        const emittedTypes = emitSpy.mock.calls.map(([type]) => type as ParticleType);
        expect(emittedTypes).toContain('xp_star');
        expect(screen.queryByTestId('golden-wisp')).toBeNull();
    });

    it('retire le wisp après sa durée de visibilité sans récompense', () => {
        mockLongFight();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        advanceToCombat();
        expect(screen.getByTestId('golden-wisp')).toBeInTheDocument();

        act(() => { vi.advanceTimersByTime(VISIBLE_MS); });

        expect(screen.queryByTestId('golden-wisp')).toBeNull();
        expect(mocks.addEssence).not.toHaveBeenCalled();
    });

    it('ne rend pas le wisp en phase résultat', () => {
        mockShortFight();

        render(
            <CombatView
                player={player}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        advanceToCombat();
        expect(screen.getByTestId('golden-wisp')).toBeInTheDocument();

        act(() => { vi.advanceTimersByTime(1040); });
        act(() => { vi.advanceTimersByTime(1200); });

        expect(screen.getByText('CONTINUE')).toBeInTheDocument();
        expect(screen.queryByTestId('golden-wisp')).toBeNull();
    });

    it('ne change pas l’issue du combat quand le wisp est tapé', async () => {
        mockShortFight();
        vi.spyOn(xpUtils, 'calculateFightXp').mockReturnValue(42);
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

        advanceToCombat();
        act(() => { fireEvent.click(screen.getByTestId('golden-wisp')); });
        act(() => { vi.advanceTimersByTime(1040); });
        act(() => { vi.advanceTimersByTime(1200); });

        await act(async () => {
            fireEvent.click(screen.getByText('CONTINUE'));
        });

        expect(onComplete).toHaveBeenCalledWith(true, 42, undefined, { hpRemainingRatio: 1, durationMs: 1000 });
    });

    it('désactive le wisp sans identifiant de personnage', () => {
        mockLongFight();

        render(
            <CombatView
                player={{ ...player, id: undefined }}
                opponent={opponent}
                matchType="balanced"
                onComplete={vi.fn()}
                onClose={vi.fn()}
            />
        );

        advanceToCombat();

        expect(screen.queryByTestId('golden-wisp')).toBeNull();
    });
});
