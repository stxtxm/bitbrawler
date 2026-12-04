import { describe, expect, it } from 'vitest';
import {
  detectBossPhaseChanges,
  getBossHpPhase,
  getBossHpSegments,
} from '../../components/arena/bossCombat';

describe('bossCombat HP segmentation', () => {
  it('maps HP ratio to 3 boss phases', () => {
    expect(getBossHpPhase(100, 100)).toBe(1);
    expect(getBossHpPhase(68, 100)).toBe(1);
    expect(getBossHpPhase(67, 100)).toBe(1);
    expect(getBossHpPhase(66, 100)).toBe(2);
    expect(getBossHpPhase(34, 100)).toBe(2);
    expect(getBossHpPhase(33, 100)).toBe(3);
    expect(getBossHpPhase(0, 100)).toBe(3);
  });

  it('returns segment fill ratios for a 3-segment bar', () => {
    expect(getBossHpSegments(100, 100)).toEqual([1, 1, 1]);
    const segmentsAt67 = getBossHpSegments(67, 100);
    expect(segmentsAt67[0]).toBeCloseTo(0.01, 5);
    expect(segmentsAt67[1]).toBe(1);
    expect(segmentsAt67[2]).toBe(1);
    const segmentsAt50 = getBossHpSegments(50, 100);
    expect(segmentsAt50[0]).toBe(0);
    expect(segmentsAt50[1]).toBeCloseTo(0.5, 5);
    expect(segmentsAt50[2]).toBe(1);
    expect(getBossHpSegments(0, 100)).toEqual([0, 0, 0]);
  });

  it('detects a phase change when crossing the 67% threshold', () => {
    expect(detectBossPhaseChanges(680, 660, 1000)).toEqual([
      {
        fromPhase: 1,
        toPhase: 2,
        previousHp: 680,
        currentHp: 660,
        maxHp: 1000,
      },
    ]);
  });

  it('detects a phase change when crossing the 33% threshold', () => {
    expect(detectBossPhaseChanges(340, 320, 1000)).toEqual([
      {
        fromPhase: 2,
        toPhase: 3,
        previousHp: 340,
        currentHp: 320,
        maxHp: 1000,
      },
    ]);
  });

  it('emits both phase changes when HP drops across both thresholds at once', () => {
    expect(detectBossPhaseChanges(900, 100, 1000)).toEqual([
      {
        fromPhase: 1,
        toPhase: 2,
        previousHp: 900,
        currentHp: 100,
        maxHp: 1000,
      },
      {
        fromPhase: 2,
        toPhase: 3,
        previousHp: 900,
        currentHp: 100,
        maxHp: 1000,
      },
    ]);
  });

  it('does not emit phase changes when HP stays in the same segment', () => {
    expect(detectBossPhaseChanges(900, 800, 1000)).toEqual([]);
    expect(detectBossPhaseChanges(500, 400, 1000)).toEqual([]);
    expect(detectBossPhaseChanges(200, 100, 1000)).toEqual([]);
  });

  it('does not emit phase changes when HP heals upward', () => {
    expect(detectBossPhaseChanges(100, 500, 1000)).toEqual([]);
  });
});
