export type ActiveXpRewardType = 'title' | 'frame' | 'particles' | 'emote';

export interface ActiveXpMilestone {
  id: string;
  threshold: number;
  title: string;
  rewardType: ActiveXpRewardType;
  rewardLabel: string;
  cosmeticId?: string;
  rewardEmote?: string;
}

export const ACTIVE_XP_MILESTONES: readonly ActiveXpMilestone[] = [
  {
    id: 'active_xp_10k',
    threshold: 10_000,
    title: 'Fighter',
    rewardType: 'title',
    rewardLabel: 'Titre « Fighter »',
  },
  {
    id: 'active_xp_50k',
    threshold: 50_000,
    title: 'Warrior',
    rewardType: 'frame',
    rewardLabel: 'Titre « Warrior » · Cadre Argent',
    cosmeticId: 'frame_silver',
  },
  {
    id: 'active_xp_100k',
    threshold: 100_000,
    title: 'Champion',
    rewardType: 'particles',
    rewardLabel: 'Titre « Champion » · Effets Néon',
    cosmeticId: 'trail_neon',
  },
  {
    id: 'active_xp_250k',
    threshold: 250_000,
    title: 'Legend',
    rewardType: 'emote',
    rewardLabel: 'Titre « Legend » · Cadre Prismatique · Emote 🏆',
    cosmeticId: 'frame_prismatic',
    rewardEmote: '🏆',
  },
];
