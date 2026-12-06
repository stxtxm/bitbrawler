export const REWARDED_AD_DAILY_CAP = 3;

export const REWARDED_AD_PLACEMENTS = [
  {
    id: 'offline_double',
    label: 'Doubler mes récompenses',
    description: 'Une courte pub pour doubler le butin de votre retour au combat.',
    rewardLabel: 'Récompenses ×2',
  },
  {
    id: 'fight_bonus',
    label: 'Un combat supplémentaire',
    description: 'Une courte pub pour disputer un combat PvP de plus aujourd’hui.',
    rewardLabel: '+1 combat',
  },
  {
    id: 'shop_reroll',
    label: 'Relancer la vitrine',
    description: 'Une courte pub pour découvrir trois nouvelles offres à la boutique.',
    rewardLabel: 'Vitrine relancée',
  },
] as const;

export type RewardedAdPlacement = (typeof REWARDED_AD_PLACEMENTS)[number]['id'];

export const REWARDED_AD_MESSAGES = {
  consentRequired:
    'Aucune récompense n’est créditée sans votre accord : lancez une pub uniquement depuis son bouton.',
  dailyCapReached: 'Limite de 3 pubs récompensées atteinte pour aujourd’hui. Revenez demain !',
  invalidPlacement: 'Cette récompense n’est pas disponible.',
  reservationMissing: 'Lancez la pub depuis son bouton avant de récupérer la récompense.',
  alreadyConsumed: 'Cette récompense a déjà été récupérée.',
  optedOut: 'Les pubs récompensées sont désactivées.',
} as const;
