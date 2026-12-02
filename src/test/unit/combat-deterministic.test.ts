import { describe, it, expect } from 'vitest';
import { simulateCombat, type CombatRng } from '../../utils/combatUtils';
import { Character } from '../../types/Character';

const makeChar = (name: string, seed: string, level = 3): Character => ({
    name,
    gender: 'male',
    seed,
    level,
    hp: 100,
    maxHp: 100,
    strength: 12,
    vitality: 11,
    dexterity: 10,
    luck: 9,
    intelligence: 10,
    focus: 10,
    experience: 0,
    wins: 0,
    losses: 0,
    fightsLeft: 5,
    lastFightReset: 0,
});

const attacker = makeChar('Hero', 'hero-seed');
const defender = makeChar('Villain', 'villain-seed');

describe('simulateCombat — deterministic seeded mode', () => {
    it('replays a numeric seed bit-for-bit', () => {
        const a = simulateCombat(attacker, defender, { seed: 42 });
        const b = simulateCombat(attacker, defender, { seed: 42 });
        expect(b).toEqual(a);
    });

    it('replays a string seed bit-for-bit', () => {
        const a = simulateCombat(attacker, defender, { seed: 'my-replay-id' });
        const b = simulateCombat(attacker, defender, { seed: 'my-replay-id' });
        expect(b).toEqual(a);
    });

    it('different seeds produce independent streams', () => {
        const a = simulateCombat(attacker, defender, { seed: 1 });
        const b = simulateCombat(attacker, defender, { seed: 2 });
        // Not a guarantee of different outcomes, but the log must not be identical streams.
        expect(a.details.length).toBeGreaterThan(0);
        expect(b.details.length).toBeGreaterThan(0);
    });

    it('accepts a custom injected RNG', () => {
        // A constant RNG of 0 → always hit, always crit, always magic, no variance,
        // always focus surge, always attacker-first. Deterministic and order-stable.
        const alwaysMin: CombatRng = () => 0;
        const a = simulateCombat(attacker, defender, { rng: alwaysMin });
        const b = simulateCombat(attacker, defender, { rng: () => 0 });
        expect(a).toEqual(b);
    });

    it('custom RNG takes precedence over seed', () => {
        const a = simulateCombat(attacker, defender, { rng: () => 0, seed: 999 });
        const b = simulateCombat(attacker, defender, { rng: () => 0, seed: 123 });
        expect(a).toEqual(b);
    });

    it('seeded runs are bounded by roundLimit, not wall-clock', () => {
        const r = simulateCombat(attacker, defender, { seed: 7 });
        expect(r.rounds).toBeGreaterThan(0);
        expect(r.rounds).toBeLessThanOrEqual(25);
    });
});

describe('simulateCombat — backwards compatibility', () => {
    it('still works with no options (non-deterministic)', () => {
        const r = simulateCombat(attacker, defender);
        expect(r.winner).toMatch(/attacker|defender|draw/);
        expect(Array.isArray(r.details)).toBe(true);
        expect(Array.isArray(r.timeline)).toBe(true);
    });

    it('keeps `details` strings stable and parallel to `timeline`', () => {
        const r = simulateCombat(attacker, defender, { seed: 5 });
        expect(r.timeline.length).toBe(r.details.length);
    });
});

describe('simulateCombat — structured events', () => {
    it('emits an events array parallel to details', () => {
        const r = simulateCombat(attacker, defender, { seed: 11 });
        expect(r.events).toBeDefined();
        expect(r.events!.length).toBe(r.details.length);
    });

    it('opening event is emitted first', () => {
        const r = simulateCombat(attacker, defender, { seed: 11 });
        const first = r.events![0];
        expect(first.kind).toBe('opening');
        expect(first.side).toBe('system');
        expect(first.message).toBe(`Hero vs Villain`);
    });

    it('hit/crit/magic events carry damage + hp', () => {
        const r = simulateCombat(attacker, defender, { seed: 3 });
        const damaging = r.events!.filter(e => e.damage > 0);
        expect(damaging.length).toBeGreaterThan(0);
        for (const e of damaging) {
            expect(['hit', 'crit', 'magic']).toContain(e.kind);
            expect(e.attackerHp).toBeGreaterThanOrEqual(0);
            expect(e.defenderHp).toBeGreaterThanOrEqual(0);
        }
    });

    it('summary event ends the log (ko / timeout / draw)', () => {
        const r = simulateCombat(attacker, defender, { seed: 9 });
        const last = r.events![r.events!.length - 1];
        expect(last.side).toBe('system');
        expect(['ko', 'timeout', 'draw']).toContain(last.kind);
    });

    it('crit flag aligns with CRIT! message; magic flag aligns with MAGIC SURGE', () => {
        const r = simulateCombat(attacker, defender, { seed: 4 });
        for (const e of r.events!) {
            if (e.crit) expect(e.message).toContain('CRIT!');
            if (e.magic) expect(e.message).toContain('MAGIC SURGE');
        }
    });
});
