import { useCallback, useEffect, useState } from 'react';
import type { ActiveXpMilestone } from '../data/activeXpMilestones';
import { resolveMilestoneUnlocks } from '../utils/activeXpMilestoneUtils';

export interface UseActiveXpMilestonesResult {
  lastUnlockedMilestone: ActiveXpMilestone | null;
  dismiss: () => void;
}

export function useActiveXpMilestones(
  characterId?: string,
  activeXp = 0,
): UseActiveXpMilestonesResult {
  const [lastUnlockedMilestone, setLastUnlockedMilestone] = useState<ActiveXpMilestone | null>(null);

  useEffect(() => {
    if (!characterId) return;
    const newlyUnlocked = resolveMilestoneUnlocks(characterId, activeXp);
    if (newlyUnlocked.length > 0) {
      setLastUnlockedMilestone(newlyUnlocked[newlyUnlocked.length - 1]);
    }
  }, [characterId, activeXp]);

  const dismiss = useCallback(() => {
    setLastUnlockedMilestone(null);
  }, []);

  return { lastUnlockedMilestone, dismiss };
}
