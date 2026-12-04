export const CREW_RULES = {
  MIN_SIZE: 3,
  MAX_SIZE: 8,
  INVITE_CODE_LENGTH: 6,
  INVITE_CODE_ALPHABET: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  INACTIVE_DAYS: 7,
  REWARD_ESSENCE_PER_KILL: 60,
  REWARD_BANNER_ID: 'crew_raid_banner',
} as const;

export const CREW_EMOTES = {
  GG: 'gg',
  READY: 'ready',
  FIRE: 'fire',
  FOCUS: 'focus',
  THANKS: 'thanks',
  WAIT: 'wait',
} as const;

export type CrewEmote = (typeof CREW_EMOTES)[keyof typeof CREW_EMOTES];
export type CrewEmoteId = CrewEmote;

export const CREW_EMOTE_LIST: readonly CrewEmote[] = Object.values(CREW_EMOTES);
