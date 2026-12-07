import { describe, it, expect } from 'vitest';
import { DAILY_CONTRACTS, getDailyContract } from '../../data/dailyContracts';
import type { DailyContractBucket } from '../../data/dailyContracts';

const BUCKETS: DailyContractBucket[] = ['COMBAT', 'FORGE', 'COLLECTION'];

describe('dailyContracts data', () => {
  it('exposes exactly one contract per bucket', () => {
    expect(Object.keys(DAILY_CONTRACTS).sort()).toEqual([...BUCKETS].sort());
    const buckets = Object.values(DAILY_CONTRACTS).map((contract) => contract.bucket);
    expect(buckets).toHaveLength(3);
    expect(new Set(buckets).size).toBe(3);
  });

  it('keeps each entry consistent with its bucket key', () => {
    for (const bucket of BUCKETS) {
      const contract = DAILY_CONTRACTS[bucket];
      expect(contract.bucket).toBe(bucket);
      expect(contract.id.length).toBeGreaterThan(0);
      expect(contract.label.length).toBeGreaterThan(0);
      expect(contract.description.length).toBeGreaterThan(0);
    }
  });

  it('uses strictly positive integer targets', () => {
    for (const contract of Object.values(DAILY_CONTRACTS)) {
      expect(contract.target).toBeGreaterThan(0);
      expect(Number.isInteger(contract.target)).toBe(true);
    }
  });

  it('bounds every essence reward to [10, 15]', () => {
    for (const contract of Object.values(DAILY_CONTRACTS)) {
      expect(contract.essenceReward).toBeGreaterThanOrEqual(10);
      expect(contract.essenceReward).toBeLessThanOrEqual(15);
      expect(Number.isInteger(contract.essenceReward)).toBe(true);
    }
  });

  it('has unique ids resolvable through getDailyContract', () => {
    const contracts = Object.values(DAILY_CONTRACTS);
    const ids = contracts.map((contract) => contract.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const contract of contracts) {
      expect(getDailyContract(contract.id)).toEqual(contract);
    }
  });

  it('returns undefined for an unknown contract id', () => {
    expect(getDailyContract('inconnu')).toBeUndefined();
  });
});
