export const BOSS_HP_SEGMENT_COUNT = 3;

export const BOSS_HP_PHASE_THRESHOLDS = [2 / 3, 1 / 3] as const;

export type BossHpPhase = 1 | 2 | 3;

export interface BossPhaseChange {
  fromPhase: BossHpPhase;
  toPhase: BossHpPhase;
  previousHp: number;
  currentHp: number;
  maxHp: number;
}

export function getBossHpPhase(hp: number, maxHp: number): BossHpPhase {
  if (maxHp <= 0) return 1;
  const ratio = Math.max(0, Math.min(1, hp / maxHp));
  if (ratio > BOSS_HP_PHASE_THRESHOLDS[0]) return 1;
  if (ratio > BOSS_HP_PHASE_THRESHOLDS[1]) return 2;
  return 3;
}

export function getBossHpSegments(hp: number, maxHp: number): [number, number, number] {
  if (maxHp <= 0) return [0, 0, 0];
  const safeHp = Math.max(0, Math.min(hp, maxHp));
  const segmentSize = maxHp / BOSS_HP_SEGMENT_COUNT;
  return [0, 1, 2].map((index) => {
    const segmentStart = maxHp - segmentSize * (index + 1);
    const filled = Math.max(0, Math.min(segmentSize, safeHp - segmentStart));
    return segmentSize > 0 ? filled / segmentSize : 0;
  }) as [number, number, number];
}

export function detectBossPhaseChanges(
  previousHp: number,
  currentHp: number,
  maxHp: number,
): BossPhaseChange[] {
  if (maxHp <= 0) return [];
  const prev = Math.max(0, Math.min(previousHp, maxHp));
  const next = Math.max(0, Math.min(currentHp, maxHp));
  if (next >= prev) return [];

  const fromPhase = getBossHpPhase(prev, maxHp);
  const toPhase = getBossHpPhase(next, maxHp);
  if (fromPhase === toPhase) return [];

  const changes: BossPhaseChange[] = [];
  for (let phase = (fromPhase + 1) as BossHpPhase; phase <= toPhase; phase += 1) {
    changes.push({
      fromPhase: (phase - 1) as BossHpPhase,
      toPhase: phase as BossHpPhase,
      previousHp: prev,
      currentHp: next,
      maxHp,
    });
  }
  return changes;
}
