import { mulberry32 } from './randomUtils';

export type ReturnRiteId = 'fervor' | 'spoils' | 'momentum' | 'riposte';

export type ReturnRiteRarity = 'uncommon' | 'rare' | 'epic' | 'legendary';

export type ReturnRiteEffect = 'xp_boost' | 'bonus_loot' | 'idle_speed' | 'damage_boost';

export interface ReturnRiteDefinition {
  id: ReturnRiteId;
  name: string;
  icon: string;
  description: string;
  rarity: ReturnRiteRarity;
  effect: ReturnRiteEffect;
}

export const RETURN_RITES_CONFIG = {
  OFFER_COUNT: 3,
  XP_BOOST_MULTIPLIER: 1.5,
  XP_BOOST_FIGHTS: 3,
  FREE_REROLLS: 1,
  BONUS_ESSENCE: 10,
  IDLE_SPEED_MULTIPLIER: 1.25,
  IDLE_SPEED_DURATION_MS: 30 * 60_000,
  RIPOSTE_DAMAGE_MULTIPLIER: 1.1,
  RIPOSTE_FIGHTS: 3,
  RIPOSTE_MIN_STREAK: 2,
} as const;

const RITE_BY_ID: Record<ReturnRiteId, ReturnRiteDefinition> = {
  fervor: {
    id: 'fervor',
    name: 'Ferveur',
    icon: '✦',
    description: '+50 % XP sur les 3 prochains combats',
    rarity: 'rare',
    effect: 'xp_boost',
  },
  spoils: {
    id: 'spoils',
    name: 'Butin',
    icon: '💎',
    description: '+1 reroll shop gratuit et +10 essence',
    rarity: 'epic',
    effect: 'bonus_loot',
  },
  momentum: {
    id: 'momentum',
    name: 'Élan',
    icon: '⚡',
    description: '+25 % de vitesse idle pendant 30 min',
    rarity: 'uncommon',
    effect: 'idle_speed',
  },
  riposte: {
    id: 'riposte',
    name: 'Riposte',
    icon: '⚔',
    description: '+10 % de dégâts sur les 3 prochains combats',
    rarity: 'legendary',
    effect: 'damage_boost',
  },
};

const POOL_ORDER: ReturnRiteId[] = ['fervor', 'spoils', 'momentum', 'riposte'];

export const RETURN_RITE_POOL: readonly ReturnRiteDefinition[] = POOL_ORDER.map(
  (id) => RITE_BY_ID[id],
);

export function getReturnRiteDefinition(id: ReturnRiteId): ReturnRiteDefinition {
  return RITE_BY_ID[id];
}

function normalizeStreak(streak: number | null | undefined): number {
  return typeof streak === 'number' && Number.isFinite(streak) && streak > 0
    ? Math.floor(streak)
    : 0;
}

export function getEligibleReturnRites(streak: number | null | undefined): ReturnRiteDefinition[] {
  const safeStreak = normalizeStreak(streak);
  return RETURN_RITE_POOL.filter(
    (rite) => rite.id !== 'riposte' || safeStreak >= RETURN_RITES_CONFIG.RIPOSTE_MIN_STREAK,
  );
}

export interface ReturnRiteDrawContext {
  characterId: string;
  day: string;
  streak: number;
  biomeId: string;
}

function hashSeed(text: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seedText(context: ReturnRiteDrawContext): string {
  const streak = normalizeStreak(context.streak);
  return [
    context.characterId ?? '',
    context.day ?? '',
    String(streak),
    context.biomeId ?? '',
  ].join('|');
}

export function drawReturnRites(context: ReturnRiteDrawContext): ReturnRiteDefinition[] {
  const eligible = getEligibleReturnRites(context?.streak);
  const rand = mulberry32(hashSeed(seedText(context)));
  const shuffled = [...eligible];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.min(RETURN_RITES_CONFIG.OFFER_COUNT, shuffled.length));
}

export interface ReturnRiteState {
  version: 1;
  day: string;
  offers: ReturnRiteId[];
  chosen: ReturnRiteId | null;
  chosenAt: number | null;
  xpFightsRemaining: number;
  damageFightsRemaining: number;
  idleSpeedUntil: number;
}

const STORAGE_PREFIX = 'bitbrawler_return_rites_';
const STATE_VERSION = 1;

const memoryStore = new Map<string, ReturnRiteState>();

function storageKey(characterId: string): string {
  return `${STORAGE_PREFIX}${characterId}`;
}

function storageAvailable(): boolean {
  try {
    return (
      typeof globalThis.localStorage !== 'undefined' &&
      globalThis.localStorage.getItem !== undefined
    );
  } catch {
    return false;
  }
}

function isRiteId(value: unknown): value is ReturnRiteId {
  return typeof value === 'string' && value in RITE_BY_ID;
}

function normalizeCounter(value: unknown, cap: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(cap, Math.floor(value))
    : 0;
}

function normalizeTimestamp(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function defaultState(): ReturnRiteState {
  return {
    version: STATE_VERSION,
    day: '',
    offers: [],
    chosen: null,
    chosenAt: null,
    xpFightsRemaining: 0,
    damageFightsRemaining: 0,
    idleSpeedUntil: 0,
  };
}

function normalizeState(raw: unknown): ReturnRiteState {
  if (!raw || typeof raw !== 'object') return defaultState();
  const candidate = raw as Partial<ReturnRiteState>;
  const offers = Array.isArray(candidate.offers)
    ? candidate.offers.filter(isRiteId).filter((id, index, all) => all.indexOf(id) === index)
    : [];
  const chosen = isRiteId(candidate.chosen) && offers.includes(candidate.chosen)
    ? candidate.chosen
    : null;
  return {
    version: STATE_VERSION,
    day: typeof candidate.day === 'string' ? candidate.day : '',
    offers,
    chosen,
    chosenAt: chosen ? normalizeTimestamp(candidate.chosenAt) : null,
    xpFightsRemaining: normalizeCounter(candidate.xpFightsRemaining, RETURN_RITES_CONFIG.XP_BOOST_FIGHTS),
    damageFightsRemaining: normalizeCounter(candidate.damageFightsRemaining, RETURN_RITES_CONFIG.RIPOSTE_FIGHTS),
    idleSpeedUntil: normalizeTimestamp(candidate.idleSpeedUntil),
  };
}

export function getReturnRiteState(characterId: string): ReturnRiteState {
  if (!characterId) return defaultState();
  const key = storageKey(characterId);
  const memory = memoryStore.get(key);
  if (memory) return { ...memory, offers: [...memory.offers] };
  if (!storageAvailable()) return defaultState();
  try {
    const raw = globalThis.localStorage.getItem(key);
    if (!raw) return defaultState();
    const normalized = normalizeState(JSON.parse(raw) as unknown);
    memoryStore.set(key, normalized);
    return { ...normalized, offers: [...normalized.offers] };
  } catch {
    return defaultState();
  }
}

function writeReturnRiteState(characterId: string, state: ReturnRiteState): ReturnRiteState {
  const normalized = normalizeState(state);
  const key = storageKey(characterId);
  memoryStore.set(key, normalized);
  if (storageAvailable()) {
    try {
      globalThis.localStorage.setItem(key, JSON.stringify(normalized));
    } catch {
      // stockage plein ou indisponible : le cache mémoire suffit pour la session
    }
  }
  return { ...normalized, offers: [...normalized.offers] };
}

export function clearReturnRiteState(characterId?: string): void {
  if (characterId) {
    memoryStore.delete(storageKey(characterId));
    if (storageAvailable()) {
      try {
        globalThis.localStorage.removeItem(storageKey(characterId));
      } catch {
        // ignore
      }
    }
    return;
  }

  memoryStore.clear();
  if (!storageAvailable()) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < globalThis.localStorage.length; i++) {
      const key = globalThis.localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => globalThis.localStorage.removeItem(key));
  } catch {
    // ignore
  }
}

export interface ReturnRiteOfferContext {
  day: string;
  streak: number;
  biomeId: string;
}

export function ensureReturnRiteOffers(
  characterId: string,
  context: ReturnRiteOfferContext,
): ReturnRiteState {
  if (!characterId) return defaultState();
  const current = getReturnRiteState(characterId);
  const day = typeof context?.day === 'string' ? context.day : '';

  if (current.day !== day) {
    current.day = day;
    current.offers = [];
    current.chosen = null;
    current.chosenAt = null;
  }

  if (current.offers.length === 0) {
    current.offers = drawReturnRites({
      characterId,
      day,
      streak: context?.streak ?? 0,
      biomeId: context?.biomeId ?? '',
    }).map((rite) => rite.id);
  }

  return writeReturnRiteState(characterId, current);
}

export interface ReturnRiteChoiceResult {
  state: ReturnRiteState;
  essenceGranted: number;
  freeRerollsGranted: number;
}

export function chooseReturnRite(
  characterId: string,
  riteId: ReturnRiteId,
  now = Date.now(),
): ReturnRiteChoiceResult | null {
  if (!characterId || !isRiteId(riteId)) return null;
  const current = getReturnRiteState(characterId);
  if (current.chosen !== null) return null;
  if (!current.offers.includes(riteId)) return null;

  const timestamp = normalizeTimestamp(now) || Date.now();
  let essenceGranted = 0;
  let freeRerollsGranted = 0;

  if (riteId === 'fervor') {
    current.xpFightsRemaining = Math.min(
      RETURN_RITES_CONFIG.XP_BOOST_FIGHTS,
      current.xpFightsRemaining + RETURN_RITES_CONFIG.XP_BOOST_FIGHTS,
    );
  } else if (riteId === 'spoils') {
    essenceGranted = RETURN_RITES_CONFIG.BONUS_ESSENCE;
    freeRerollsGranted = RETURN_RITES_CONFIG.FREE_REROLLS;
  } else if (riteId === 'momentum') {
    current.idleSpeedUntil = timestamp + RETURN_RITES_CONFIG.IDLE_SPEED_DURATION_MS;
  } else if (riteId === 'riposte') {
    current.damageFightsRemaining = Math.min(
      RETURN_RITES_CONFIG.RIPOSTE_FIGHTS,
      current.damageFightsRemaining + RETURN_RITES_CONFIG.RIPOSTE_FIGHTS,
    );
  }

  current.chosen = riteId;
  current.chosenAt = timestamp;

  return {
    state: writeReturnRiteState(characterId, current),
    essenceGranted,
    freeRerollsGranted,
  };
}

export interface ReturnRiteBuffs {
  xpMultiplier: number;
  xpFightsRemaining: number;
  damageMultiplier: number;
  damageFightsRemaining: number;
  idleSpeedMultiplier: number;
  idleSpeedRemainingMs: number;
}

const NO_BUFFS: ReturnRiteBuffs = {
  xpMultiplier: 1,
  xpFightsRemaining: 0,
  damageMultiplier: 1,
  damageFightsRemaining: 0,
  idleSpeedMultiplier: 1,
  idleSpeedRemainingMs: 0,
};

export function getReturnRiteBuffs(characterId: string, now = Date.now()): ReturnRiteBuffs {
  if (!characterId) return { ...NO_BUFFS };
  const state = getReturnRiteState(characterId);
  const timestamp = normalizeTimestamp(now) || Date.now();
  const idleSpeedCap = timestamp + RETURN_RITES_CONFIG.IDLE_SPEED_DURATION_MS;
  const idleSpeedUntil = Math.min(state.idleSpeedUntil, idleSpeedCap);
  const idleSpeedRemainingMs = Math.max(0, idleSpeedUntil - timestamp);

  return {
    xpMultiplier: state.xpFightsRemaining > 0 ? RETURN_RITES_CONFIG.XP_BOOST_MULTIPLIER : 1,
    xpFightsRemaining: state.xpFightsRemaining,
    damageMultiplier:
      state.damageFightsRemaining > 0 ? RETURN_RITES_CONFIG.RIPOSTE_DAMAGE_MULTIPLIER : 1,
    damageFightsRemaining: state.damageFightsRemaining,
    idleSpeedMultiplier:
      idleSpeedRemainingMs > 0 ? RETURN_RITES_CONFIG.IDLE_SPEED_MULTIPLIER : 1,
    idleSpeedRemainingMs,
  };
}

export function consumeReturnRiteFight(
  characterId: string,
  kind: 'xp' | 'damage',
  now = Date.now(),
): ReturnRiteBuffs {
  if (!characterId) return { ...NO_BUFFS };
  const state = getReturnRiteState(characterId);
  if (kind === 'xp' && state.xpFightsRemaining > 0) {
    state.xpFightsRemaining -= 1;
  } else if (kind === 'damage' && state.damageFightsRemaining > 0) {
    state.damageFightsRemaining -= 1;
  } else {
    return getReturnRiteBuffs(characterId, now);
  }
  writeReturnRiteState(characterId, state);
  return getReturnRiteBuffs(characterId, now);
}
