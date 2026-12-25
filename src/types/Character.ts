export interface FightHistory {
  date: number; // Timestamp
  opponentName: string;
  won: boolean;
  xpGained?: number;
  essenceGained?: number;
}

export interface IncomingFightHistory {
  date: number; // Timestamp
  attackerName: string;
  attackerId?: string;
  attackerIsBot?: boolean;
  won: boolean; // Defender perspective
  source?: 'player' | 'bot';
  xpGained?: number; // Defender reward (XP) from this incoming fight
  essenceGained?: number; // Defender reward (essence) from this incoming fight
}

export interface PendingFightOpponent {
  id?: string;
  name: string;
  gender: 'male' | 'female';
  seed: string;
  appearance?: CharacterAppearance;
  level: number;
  experience: number;
  strength: number;
  vitality: number;
  dexterity: number;
  luck: number;
  intelligence: number;
  focus: number;
  hp: number;
  maxHp: number;
  wins: number;
  losses: number;
  fightsLeft: number;
  lastFightReset: number;
  isBot?: boolean;
  inventory?: string[];
  equippedItems?: {
    weapon: string | null;
    armor: string | null;
    accessory: string | null;
  };
}

export interface PendingFight {
  status: 'searching' | 'matched';
  startedAt: number;
  opponent?: PendingFightOpponent;
  matchType?: 'balanced' | 'similar' | 'pve' | 'boss';
  bonusFight?: 'burst' | 'midday';
}

import { ItemRarity, PixelItemAsset } from './Item';
import type { BossProgress } from '../utils/bossUtils';
import type { BossId } from '../data/bossAssets';
import type { CharacterDualXpState } from '../dualXP/characterState';

// ─── Forge System Types ────────────────────────────────────────────────────

/**
 * Result from salvaging a single item.
 */
export interface SalvageResult {
  itemId: string;
  itemName: string;
  rarity: ItemRarity;
  essenceYield: number;
}

/**
 * Result from performing a fusion of 3 items.
 */
export interface FusionResult {
  success: boolean;
  resultItem: PixelItemAsset | null;
  essenceConsumed: number;
  itemsConsumed: string[];
  lucky: boolean;
}

/**
 * Result from upgrading an item.
 */
export interface UpgradeResult {
  success: boolean;
  itemId: string;
  previousLevel: number;
  newLevel: number;
  essenceConsumed: number;
}

/**
 * Describes a forge recipe — the inputs, cost, and expected output of a fusion.
 */
export interface ForgeRecipe {
  inputItems: PixelItemAsset[];
  inputRarity: ItemRarity;
  outputRarity: ItemRarity;
  essenceCost: number;
  lucky: boolean;
}

export interface CharacterCompanionJournalEntry {
  day: string;
  kind: 'return' | 'bored' | 'evolved';
  text: string;
}

export interface CharacterCompanion {
  id?: string;
  xp?: number;
  level?: number;
  journal?: CharacterCompanionJournalEntry[];
  pity?: number;
}

export type BuildPresetSlot = 'weapon' | 'armor' | 'accessory';

/** Saved equipment stance. A character holds at most 3 build presets. */
export interface BuildPreset {
  id: string;
  name: string;
  equippedItems: Record<BuildPresetSlot, string | null>;
}

export interface Character {
  id?: string;
  seed: string;
  name: string;
  gender: 'male' | 'female';
  level: number;
  experience: number;
  activeXp?: number;

  // Simplified RPG Stats (4 Stats System)
  strength: number;  // Force
  vitality: number;  // Vitalité / Endurance
  dexterity: number; // Dexterité / Précision
  luck: number;      // Chance / Critiques
  intelligence: number; // Intelligence / Magie
  focus: number;     // Focus / Précision / Contrôle

  // Derived
  hp: number;
  maxHp: number;

  wins: number;
  losses: number;

  // Daily System
  fightsLeft: number;
  pveFightsLeft?: number; // PvE fights remaining (separate pool)
  lastFightReset: number; // Timestamp
  isBot?: boolean; // To identify automated characters
  autoMode?: boolean; // Human-controlled character delegated to the bot engine
  fightHistory?: FightHistory[];
  incomingFightHistory?: IncomingFightHistory[]; // Incoming attacks (no XP/progression impact)
  foughtToday?: string[]; // Array of ids fought today
  statPoints?: number; // Unspent stat points from level-ups
  inventory?: string[]; // Item ids
  lastLootRoll?: number; // Timestamp (UTC) of daily lootbox roll
  lootboxStreak?: number; // Consecutive daily lootbox claims
  lootboxPityCount?: number; // Consecutive non-legendary lootbox rolls (pity counter)
  lootboxEpicPityCount?: number; // Consecutive rolls without epic or better (local-first, sans migration)
  lootboxCommonStreak?: number; // Consecutive common rolls (boost épique progressif, local-first)
  pendingFight?: PendingFight;
  equippedItems?: {
    weapon: string | null;
    armor: string | null;
    accessory: string | null;
  };
  // Saved stances (max 3 per character) kept on the Character so rebirth preserves them
  buildPresets?: BuildPreset[];

  // Idle/PvE stats
  idleStreak?: number;
  idleMaxStreak?: number;
  idleTotalKills?: number;
  idleTotalXp?: number;

  // Forge system
  essence?: number; // Essence resource for forging/upgrading
  itemUpgrades?: Record<string, number>; // Upgrade levels per item (0-MAX_UPGRADE_LEVEL)

  // Server-side idle processing watermark (timestamp)
  lastIdleCheck?: number;
  // Last user activity (for offline popup, timestamp)
  lastActive?: number;
  // Server-authoritative Paris reset day of the last daily login essence claim
  lastDailyEssenceClaim?: string | null;
  // Ascension opt-in level (0-10), unlocked at level 30+
  ascensionLevel?: number;

  // Idle investment boost (optional, local-first until migration)
  idleBoostUntil?: string;
  idleBoostMult?: number;
  idleBoostId?: 'surge' | 'overdrive';

  // Medal / Achievement system
  medalProgress?: Record<string, { completed: boolean; progress: number; unlockedAt?: number }>;
  medalInventoryBonus?: number; // Extra inventory slots from medal rewards
  medalXpBonus?: number; // Bonus XP on win from medal rewards
  medalTitle?: string; // Cosmetic title from medal
  medalAura?: boolean; // Cosmetic aura from medal

  // Monster kill tracking (per monster type for PvE medals)
  monsterKills?: Record<string, number>;
  monsterEncounters?: Record<string, number>;

  // Achievement system
  achievementProgress?: Record<string, { completed: boolean; progress: number; target: number; unlockedAt?: number }>;
  achievementTitle?: string | null; // Cosmetic title prefix shown in Hall of Fame
  achievementXpBonus?: number; // Permanent XP bonus per win from achievements
  achievementEssenceBonus?: number; // One-time essence bonus tracking (not the essence itself)
  achievementCosmetics?: string[]; // Unlocked cosmetic flags

  // Web Push notifications
  pushEndpoint?: string | null; // Push subscription endpoint persisted on the character
  pushKeys?: string | null; // Serialized push keys (p256dh + auth) persisted on the character
  pushSubscribed?: boolean; // Whether the character opted in to web push

    // Raid Boss PvE progress (persistent HP pool + daily attack gauge) — legacy void_titan
  bossProgress?: BossProgress;
  // Multi-boss map (post-abyssal): stores per-boss progress (reuse boss_progress column)
  bossProgresses?: Partial<Record<BossId, BossProgress>>;
  // Abyssal Monarch explicit alias (local-first, optional DB column)
  abyssalBossProgress?: BossProgress;

  // Seasonal Mastery Pass Lite (30j free track, no migration)
  passProgress?: { xp: number; claimed: number[] };

  burstMutator?: string | null;

  // Appearance customization (8-bit variants)
  appearance?: CharacterAppearance;

  // Codex collection (optional, tolérant DB)
  codex?: string[];
  codexPity?: number;
  shinyCodex?: string[];

  companion?: CharacterCompanion;

  // Crew Raids membership (optional, tolerant DB before migration)
  crewId?: string | null;
  crewContrib?: number | null;

  // Pixel Rebirth (optional-first, tolerant DB before migration #1122)
  rebirthCount?: number; // Persisted as rebirth_count
  soulEmbers?: number; // Persisted as soul_embers
  bossKills?: number; // Local counter only, not mapped to DB in v1
  legendaryLooted?: number; // Local counter only, not mapped to DB in v1

  // Dual XP session (active/passive XP + synergies), persisted as dual_xp JSONB
  dualXp?: CharacterDualXpState;
}

export type CharacterBuild = 'slim' | 'standard' | 'broad';

export interface CharacterAppearance {
  headType?: string; // key of PIXEL_HEADS
  bodyType?: string; // key of PIXEL_BODIES
  build?: CharacterBuild;
  skinColor?: string;
  hairColor?: string;
  shirtColor?: string;
  pantsColor?: string;
  eyeColor?: string;
}
