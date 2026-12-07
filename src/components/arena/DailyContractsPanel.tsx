import { useEffect, useState } from 'react';
import { DAILY_CONTRACTS } from '../../data/dailyContracts';
import {
  DAILY_CONTRACTS_EVENT,
  getContractEssenceReward,
  loadDailyChallenges,
} from '../../utils/dailyChallengeUtils';
import type { DailyChallengeState } from '../../utils/dailyChallengeUtils';

interface DailyContractsPanelProps {
  characterId?: string;
}

export function DailyContractsPanel({ characterId }: DailyContractsPanelProps) {
  const [state, setState] = useState<DailyChallengeState | null>(() =>
    characterId ? loadDailyChallenges(characterId) : null
  );

  useEffect(() => {
    if (!characterId) return;
    setState(loadDailyChallenges(characterId));

    const handleUpdate = (event: Event) => {
      const detail = (event as CustomEvent<DailyChallengeState>).detail;
      setState(detail?.challenges ? detail : loadDailyChallenges(characterId));
    };

    window.addEventListener(DAILY_CONTRACTS_EVENT, handleUpdate);
    return () => window.removeEventListener(DAILY_CONTRACTS_EVENT, handleUpdate);
  }, [characterId]);

  if (!characterId || !state) return null;

  return (
    <div className="daily-status-compact" role="group" aria-label="Contrats quotidiens">
      <div>
        {Object.values(DAILY_CONTRACTS).map((contract) => {
          const challenge = state.challenges[contract.id];
          if (!challenge) return null;
          const reward = getContractEssenceReward(contract.id);
          const done = challenge.completed;
          return (
            <div
              key={contract.id}
              className={`streak-indicator compact ${done ? 'done' : ''}`}
              title={`${challenge.description} (${challenge.progress}/${challenge.target})`}
              aria-label={`${challenge.label} ${challenge.progress} sur ${challenge.target}${
                done ? ', terminé' : ''
              }, récompense ${reward} essence`}
            >
              <span className="label-main">{challenge.label}</span>
              <span className="streak-count">
                {challenge.progress}/{challenge.target}
              </span>
              <span className="lootbox-status">+{reward} essence</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
