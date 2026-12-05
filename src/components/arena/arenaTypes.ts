import type { MonsterId } from '../../data/monsterAssets';
import type { BiomeId } from '../../data/biomes';
import type { IdleEfficiencyData, ScenePhase, IdlePackInfo, IdleBoostState } from '../../types/IdleCombat';
import type { ItemStats, Element } from '../../types/Item';
import type { StatKey } from '../../utils/statUtils';

export type StatIconType = StatKey;

/** Onglets de l'arène : PvE (idle), PvP (matchmaking) et BOSS (raid dédié). */
export type ArenaMode = 'pve' | 'pvp' | 'boss';

export type PveSubMode = 'field_ops' | 'raid_boss';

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
  activeBoost?: IdleBoostState | null;
  onPurchaseBoost?: (boostId: 'surge' | 'overdrive') => void;
  boostPurchasing?: boolean;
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
