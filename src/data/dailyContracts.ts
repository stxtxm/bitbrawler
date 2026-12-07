export type DailyContractBucket = 'COMBAT' | 'FORGE' | 'COLLECTION';

export type DailyContractId = 'combattant' | 'artisan' | 'chasseur';

export interface DailyContractDefinition {
  id: DailyContractId;
  bucket: DailyContractBucket;
  label: string;
  description: string;
  target: number;
  essenceReward: number;
}

export const DAILY_CONTRACTS: Record<DailyContractBucket, DailyContractDefinition> = {
  COMBAT: {
    id: 'combattant',
    bucket: 'COMBAT',
    label: 'Combattant',
    description: 'Remporter ou tenter 3 combats PvP/PvE',
    target: 3,
    essenceReward: 12,
  },
  FORGE: {
    id: 'artisan',
    bucket: 'FORGE',
    label: 'Artisan',
    description: 'Forger 1 item ou acheter 1 offre du shop',
    target: 1,
    essenceReward: 12,
  },
  COLLECTION: {
    id: 'chasseur',
    bucket: 'COLLECTION',
    label: 'Chasseur',
    description: 'Affronter 1 monstre PvE différent',
    target: 1,
    essenceReward: 12,
  },
};

const DAILY_CONTRACTS_BY_ID: Record<string, DailyContractDefinition> = Object.fromEntries(
  Object.values(DAILY_CONTRACTS).map((contract) => [contract.id, contract]),
);

export function getDailyContract(id: string): DailyContractDefinition | undefined {
  return DAILY_CONTRACTS_BY_ID[id];
}
