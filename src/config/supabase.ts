import { createClient } from '@supabase/supabase-js'
import type { BuildPreset, CharacterAppearance, FightHistory, IncomingFightHistory, PendingFight } from '../types/Character'
import type { BossProgress } from '../utils/bossUtils'

// Database of record: bhbpvbfvuayafygdrbgb. Decided 2026-10-11 — an hosting
// migration exposed the split between two projects, so the hardcoded fallback
// matches the deploy target instead of silently disagreeing with it. The
// legacy project (gunuqjythwgbdbuyshoh) is kept in .env.example as an
// emergency revert path.
//
// Note: this fallback only triggers when VITE_SUPABASE_URL is missing at build
// time. If that ever happens the whole app silently talks to this database —
// verify the subdomain actually embedded in the bundle after any host change.
// These are public anon keys; the service_role key lives only in server env.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://bhbpvbfvuayafygdrbgb.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_TvmRepD1Trhu5bQIGZbkmg_YZ3FI3Gn'

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('supabaseUrl or supabaseAnonKey is required')
}

if (import.meta.env.DEV || typeof console !== 'undefined') {
  console.info('[BitBrawler] Supabase target:', supabaseUrl)
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Character table row type
export type CharacterRow = {
  id: string
  created_at: string
  name: string
  gender: string
  seed: string
  level: number
  hp: number
  max_hp: number
  strength: number
  vitality: number
  dexterity: number
  luck: number
  intelligence: number
  focus: number
  experience: number
  wins: number
  losses: number
  fights_left: number
  pve_fights_left: number
  last_fight_reset: number
  fight_history: FightHistory[]
  fought_today: string[]
  stat_points: number
  pending_fight: PendingFight | null
  inventory: string[]
  last_loot_roll: number
  lootbox_streak: number
  lootbox_pity?: number
  incoming_fight_history: IncomingFightHistory[]
  is_bot: boolean
  auto_mode: boolean
  equipped_items: {
    weapon: string | null;
    armor: string | null;
    accessory: string | null;
  } | null;
  build_presets?: BuildPreset[] | null;
  last_idle_check: string | null;
  last_active: string | null;
  last_daily_essence_claim?: string | null;
  idle_boost_until?: string | number | null;
  idle_boost_mult?: number | null;
  ascension_level?: number | null;
  idle_streak: number;
  idle_max_streak: number;
  idle_total_kills: number;
  idle_total_xp: number;
  active_xp?: number | null;
  monster_kills?: Record<string, number> | null;
  monster_encounters?: Record<string, number> | null;
  essence: number;
  item_upgrades: Record<string, number> | null;
  medal_progress?: Record<string, { completed: boolean; progress: number; unlockedAt?: number }> | null;
  medal_inventory_bonus?: number;
  medal_xp_bonus?: number;
  medal_title?: string | null;
  medal_aura?: boolean;
  push_endpoint?: string | null;
  push_keys?: string | null;
  push_subscribed?: boolean | null;
  boss_progress?: BossProgress | null;
  appearance?: CharacterAppearance | null;
  companion?: {
    id?: string;
    xp?: number;
    level?: number;
    journal?: Array<{ day: string; kind: 'return' | 'bored' | 'evolved'; text: string }>;
    pity?: number;
  } | null;
  crew_id?: string | null;
  crew_contrib?: number | null;
  rebirth_count?: number | null;
  soul_embers?: number | null;
  dual_xp?: unknown | null;
}

export type ServerTimeRow = {
  id: number
  timestamp: number
}