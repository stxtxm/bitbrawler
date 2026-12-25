import type { MonsterId } from '../../data/monsterAssets';
import type { BiomeId } from '../../data/biomes';
import type { IdleEfficiencyData, ScenePhase, IdlePackInfo } from '../../types/IdleCombat';
import type { ItemStats, Element } from '../../types/Item';
import type { StatKey } from '../../utils/statUtils';
import type { OfflineDoubleResult } from '../../utils/rewardedIdleUtils';
import type { ReturnRiteBuffs, ReturnRiteDefinition, ReturnRiteId } from '../../utils/returnRites';

export type StatIconType = StatKey;

/** Onglets de l'arène : PvE (idle), PvP (matchmaking) et BOSS (raid dédié). */
export type ArenaMode = 'pve' | 'pvp' | 'boss';


export interface ArenaStatOption {
  key: StatKey;
  label: string;
  value: number;
  hint: string;
  icon: StatIconType;
}

export interface ArenaIdleViewModel {
  currentMonster: MonsterId | null;
  scenePhase: ScenePhase;
  lastCombatResult: 'win' | 'lose' | null;
  lastCombatXp: number;
  offlineGains: { fights: number; xp: number; levels: number; essence: number; timeAway: number } | null;
  clearOfflineGains: () => void;
  doubleOfflineGains?: () => OfflineDoubleResult;
  recentLevelUp: { newLevel: number } | null;
  currentStreak: number;
  streakMilestone: number | null;
  efficiency: number | null;
  xpPerMinute: number | null;
  essencePerMinute: number | null;
  powerRatio: number | null;
  idleFightsCount: number;
  totalKills: number;
  efficiencyData: IdleEfficiencyData | null;
  remainingSeconds: number | null;
  packInfo?: IdlePackInfo | null;
  eliteName?: string | null;
  eliteElement?: Element | null;
  activeBiomeId?: BiomeId;
  selectedBiomeId?: BiomeId | null;
  unlockedBiomeIds?: BiomeId[];
  biomeRewardMultiplier?: number;
  onSelectBiome?: (id: BiomeId) => void;
  returnRiteOffers?: ReturnRiteDefinition[];
  selectedReturnRiteId?: ReturnRiteId | null;
  onSelectReturnRite?: (id: ReturnRiteId) => void;
  returnRiteBuffs?: ReturnRiteBuffs | null;
}

export type InventoryStatKey = keyof ItemStats;

export interface InventoryStatEntry {
  key: InventoryStatKey;
  value: number;
}

export type InventoryStatMetaMap = Record<InventoryStatKey, {
  icon: StatIconType;
  label: string;
}>;
