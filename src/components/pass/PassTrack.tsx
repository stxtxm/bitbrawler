import { memo, useState } from 'react'
import { SeasonLeaderboard } from './SeasonLeaderboard'

export interface PassTrackRewardView {
  type: string
  amount: number
  label?: string
}

export interface PassTrackTierView {
  level: number
  xpRequired: number
  reward: PassTrackRewardView
}

export interface PassTrackPremiumRewardView {
  tier: number
  type: string
  label: string
  amount?: number
}

export interface PassTrackMissionView {
  id: string
  label: string
  progress: number
  target: number
  xp: number
  complete?: boolean
}

export interface PassTrackProps {
  seasonId: string
  passXp: number
  currentTier: number
  progressPct: number
  claimed: number[]
  tiers: PassTrackTierView[]
  maxXp: number
  xpToNext: number
  premium?: boolean
  premiumClaimed?: number[]
  premiumRewards?: PassTrackPremiumRewardView[]
  missions?: PassTrackMissionView[]
  onClaim: (tier: number) => void
  onClaimPremium?: (tier: number) => void
  onResetSeason?: () => void
  onClose?: () => void
}

const COSMETIC_REWARD_TYPES = ['skin', 'palette', 'frame', 'cosmetic_frag']
const STAT_REWARD_TYPES = [
  'strength',
  'vitality',
  'dexterity',
  'luck',
  'intelligence',
  'focus',
  'hp',
  'max_hp',
  'stat_point',
  'stat_points',
]

function getRewardLabel(type: string, amount: number, label?: string): string {
  if (label) return label
  if (type === 'essence') return `${amount} Essence`
  if (type === 'reroll') return 'Reroll gratuit'
  if (type === 'pity') return `Pity -${amount}`
  if (type === 'biome_token') return 'Token Biome'
  if (type === 'lootbox') return amount > 1 ? `${amount} Lootboxes` : 'Lootbox'
  if (type === 'cosmetic_frag') return amount > 1 ? `${amount} Fragments cosmétiques` : 'Fragment cosmétique'
  if (type === 'skin') return amount > 1 ? `${amount} Skins` : 'Skin'
  if (type === 'palette') return amount > 1 ? `${amount} Palettes` : 'Palette'
  if (type === 'frame') return amount > 1 ? `${amount} Cadres` : 'Cadre'
  return `${type} x${amount}`
}

function isCosmeticReward(type: string): boolean {
  return COSMETIC_REWARD_TYPES.includes(type)
}

function isStatReward(type: string): boolean {
  return STAT_REWARD_TYPES.includes(type)
}

export const PassTrack = memo(function PassTrack({
  seasonId,
  passXp,
  currentTier,
  progressPct,
  claimed,
  tiers,
  maxXp,
  xpToNext,
  premium = false,
  premiumClaimed = [],
  premiumRewards = [],
  missions = [],
  onClaim,
  onClaimPremium,
  onResetSeason,
  onClose,
}: PassTrackProps) {
  const [resetStep, setResetStep] = useState<'idle' | 'confirm'>('idle')

  const premiumCosmetics = premiumRewards.filter(reward => !isStatReward(reward.type))
  const hasPremiumTrack = premium || premiumCosmetics.length > 0

  const confirmReset = () => {
    setResetStep('idle')
    onResetSeason?.()
  }

  return (
    <div className="pass-panel">
      <div className="pass-header">
        <div>
          <div className="pass-title">MASTERY PASS</div>
          <div className="pass-season-label">Saison {seasonId} — {tiers.length} paliers</div>
        </div>
        <span
          className={`pass-season-label pass-premium-badge ${premium ? 'pass-premium-active' : 'pass-premium-locked'}`}
          data-testid="pass-premium-badge"
        >
          {premium ? 'PREMIUM ACTIF' : 'PREMIUM'}
        </span>
        {onClose && (
          <button className="pass-close-btn" onClick={onClose} aria-label="Close pass track">
            ×
          </button>
        )}
      </div>

      <div className="pass-progress-bar" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
        <div className="pass-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>
      <div className="pass-progress-text">
        <span>
          Tier {currentTier} / {tiers.length}
        </span>
        <span>
          {passXp} / {maxXp} XP
        </span>
        <span>{xpToNext > 0 ? `${xpToNext} XP → prochain palier` : 'MAX'}</span>
      </div>

      {missions.length > 0 && (
        <div className="pass-missions">
          <div className="pass-title">MISSIONS DE SAISON</div>
          <div className="pass-track">
            {missions.map(mission => {
              const target = mission.target > 0 ? mission.target : 1
              const complete = mission.complete ?? mission.progress >= target
              const missionPct = Math.min(100, Math.max(0, Math.round((mission.progress / target) * 100)))
              return (
                <div
                  key={mission.id}
                  className={`pass-tier-card pass-mission ${complete ? 'pass-mission-complete' : ''}`}
                  data-testid={`pass-mission-${mission.id}`}
                >
                  <div className="pass-tier-level">{mission.label}</div>
                  <div className="pass-tier-xp">{mission.progress} / {mission.target}</div>
                  <div
                    className="pass-progress-bar"
                    role="progressbar"
                    aria-label={`Progression ${mission.label}`}
                    aria-valuenow={missionPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div className="pass-progress-fill" style={{ width: `${missionPct}%` }} />
                  </div>
                  <div className="pass-reward">
                    <span className="pass-reward-amount">+{mission.xp} XP</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="pass-track">
        {tiers.map(tier => {
          const isClaimed = claimed.includes(tier.level)
          const isUnlocked = passXp >= tier.xpRequired
          const canClaim = isUnlocked && !isClaimed
          return (
            <div
              key={tier.level}
              className={`pass-tier-card ${isClaimed ? 'pass-claimed' : ''} ${canClaim ? 'pass-unlocked' : ''}`}
              data-testid={`pass-tier-${tier.level}`}
            >
              <div className="pass-tier-level">LVL {tier.level}</div>
              <div className="pass-tier-xp">{tier.xpRequired} XP</div>
              <div className="pass-reward">
                <span className={`pass-reward-type pass-reward-${tier.reward.type}`}>{tier.reward.type}</span>
                <span className="pass-reward-amount">
                  {getRewardLabel(tier.reward.type, tier.reward.amount, tier.reward.label)}
                </span>
              </div>
              {isClaimed ? (
                <button className="pass-claim-btn pass-claimed-btn" disabled aria-label={`Tier ${tier.level} claimed`}>
                  CLAIMED
                </button>
              ) : (
                <button
                  className="pass-claim-btn"
                  onClick={() => onClaim(tier.level)}
                  disabled={!canClaim}
                  aria-label={`Claim tier ${tier.level}`}
                >
                  {canClaim ? 'CLAIM' : 'LOCKED'}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {hasPremiumTrack && (
        <div className="pass-premium-track">
          <div className="pass-header">
            <div className="pass-title">TRACK PREMIUM</div>
            <span className="pass-season-label">COSMETIQUES UNIQUEMENT</span>
          </div>
          {!premium && <div className="pass-season-label pass-premium-locked">PREMIUM VERROUILLE</div>}
          {premiumCosmetics.length > 0 && (
            <div className="pass-track">
              {premiumCosmetics.map(reward => {
                const isClaimed = premiumClaimed.includes(reward.tier)
                const tierDef = tiers.find(t => t.level === reward.tier)
                const isUnlocked = tierDef !== undefined && passXp >= tierDef.xpRequired
                const canClaim = premium && isUnlocked && !isClaimed
                return (
                  <div
                    key={reward.tier}
                    className={`pass-tier-card pass-premium-card ${isClaimed ? 'pass-claimed' : ''} ${canClaim ? 'pass-unlocked' : ''}`}
                    data-testid={`pass-premium-tier-${reward.tier}`}
                  >
                    <div className="pass-tier-level">LVL {reward.tier}</div>
                    <div className="pass-tier-xp">{tierDef ? `${tierDef.xpRequired} XP` : 'PREMIUM'}</div>
                    <div className={`pass-reward ${isCosmeticReward(reward.type) ? 'pass-reward-cosmetic' : ''}`}>
                      <span className={`pass-reward-type pass-reward-${reward.type}`}>{reward.type}</span>
                      <span className="pass-reward-amount">{getRewardLabel(reward.type, reward.amount ?? 1, reward.label)}</span>
                    </div>
                    {isClaimed ? (
                      <button
                        className="pass-claim-btn pass-claimed-btn"
                        disabled
                        aria-label={`Premium tier ${reward.tier} claimed`}
                      >
                        CLAIMED
                      </button>
                    ) : (
                      <button
                        className="pass-claim-btn"
                        onClick={() => onClaimPremium?.(reward.tier)}
                        disabled={!canClaim || !onClaimPremium}
                        aria-label={`Claim premium tier ${reward.tier}`}
                      >
                        {canClaim ? 'CLAIM' : premium ? 'LOCKED' : 'PREMIUM'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {onResetSeason && (
        <div className="pass-reset">
          {resetStep === 'idle' ? (
            <button className="pass-claim-btn" onClick={() => setResetStep('confirm')} aria-label="Reset season">
              RESET SAISON
            </button>
          ) : (
            <>
              <button className="pass-claim-btn" onClick={confirmReset} aria-label="Confirm reset season">
                CONFIRMER LE RESET
              </button>
              <button className="pass-claim-btn" onClick={() => setResetStep('idle')} aria-label="Cancel reset season">
                ANNULER
              </button>
            </>
          )}
        </div>
      )}

      <SeasonLeaderboard seasonId={seasonId} />
    </div>
  )
})
