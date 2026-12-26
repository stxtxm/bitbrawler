import { describe, expect, it } from 'vitest';
import {
  getBossPhaseAttackCue,
  getBossPhaseBannerText,
  getBossPhaseTellKey,
  getBossPhaseTellTone,
  shouldShowBossPhaseTell,
} from '../../components/arena/bossPhaseTells';

describe('bossPhaseTells', () => {
  it('returns banner text only for phases 2 and 3', () => {
    expect(getBossPhaseBannerText(1)).toBe('');
    expect(getBossPhaseBannerText(2)).toBe('PHASE 2');
    expect(getBossPhaseBannerText(3)).toBe('PHASE 3');
  });

  it('maps phase tone', () => {
    expect(getBossPhaseTellTone(1)).toBeNull();
    expect(getBossPhaseTellTone(2)).toBe('warn');
    expect(getBossPhaseTellTone(3)).toBe('danger');
  });

  it('builds a stable key for a phase change', () => {
    expect(
      getBossPhaseTellKey({
        fromPhase: 1,
        toPhase: 2,
        previousHp: 680,
        currentHp: 660,
        maxHp: 1000,
      }),
    ).toBe('1-2-660-1000');
  });

  it('detects displayable phase changes', () => {
    expect(shouldShowBossPhaseTell(null)).toBe(false);
    expect(shouldShowBossPhaseTell(undefined)).toBe(false);
    expect(
      shouldShowBossPhaseTell({
        fromPhase: 1,
        toPhase: 2,
        previousHp: 100,
        currentHp: 60,
        maxHp: 100,
      }),
    ).toBe(true);
  });

  it('telegraphs incoming heavy blows per phase (#2088)', () => {
    expect(getBossPhaseAttackCue(1)).toBe('');
    expect(getBossPhaseAttackCue(2)).toMatch(/HEAVY/);
    expect(getBossPhaseAttackCue(3)).toMatch(/HEAVY/);
    expect(getBossPhaseAttackCue(3)).toMatch(/REGEN/);
  });
});
