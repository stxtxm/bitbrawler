import { useCallback, useMemo } from 'react';
import { useGame } from '../context/GameContext';
import { COMPANION_DEFS, getCompanionDef } from '../data/companions';
import { feedCompanion, getFeedCost, FEED_PITY_THRESHOLD } from '../utils/companionFeedUtils';
import {
  getCompanionLevel,
  getCompanionXpMultiplier,
  isCompanionUnlocked,
} from '../utils/companionUtils';
import type { CharacterCompanion } from '../types/Character';

export interface UseCompanionResult {
  companion: CharacterCompanion | undefined;
  defs: typeof COMPANION_DEFS;
  unlockedIds: string[];
  canFeed: boolean;
  feedCost: number;
  pity: number;
  pityThreshold: number;
  feed: () => Promise<boolean>;
  select: (id: string) => Promise<boolean>;
  xpMultiplier: number;
  essence: number;
}

export function useCompanion(): UseCompanionResult {
  const { activeCharacter, spendEssence, setCharacter, syncCharacterToBackend } = useGame();

  const companion = activeCharacter?.companion as CharacterCompanion | undefined;
  const essence = activeCharacter?.essence ?? 0;

  const unlockedIds = useMemo(() => {
    if (!activeCharacter) return [] as string[];
    return COMPANION_DEFS.filter((d) => isCompanionUnlocked(d.id, activeCharacter)).map((d) => d.id);
  }, [activeCharacter]);

  const feedCost = useMemo(() => getFeedCost(companion), [companion]);
  const pity = Number.isFinite(companion?.pity) ? Math.max(0, Math.floor(companion?.pity ?? 0)) : 0;
  const canFeed = Boolean(
    activeCharacter &&
      companion?.id &&
      getCompanionDef(companion.id) &&
      essence >= feedCost &&
      (companion.level ?? getCompanionLevel(companion.xp ?? 0)) < 50,
  );

  const xpMultiplier = useMemo(() => getCompanionXpMultiplier(companion), [companion]);

  const select = useCallback(
    async (id: string): Promise<boolean> => {
      if (!activeCharacter) return false;
      if (!isCompanionUnlocked(id, activeCharacter)) return false;
      const def = getCompanionDef(id);
      if (!def) return false;
      const prev = activeCharacter.companion as CharacterCompanion | undefined;
      const nextCompanion: CharacterCompanion =
        prev?.id === id
          ? prev
          : { id, xp: 0, level: 1, pity: 0, journal: [] };
      const next = { ...activeCharacter, companion: nextCompanion };
      setCharacter(next);
      void syncCharacterToBackend(next);
      return true;
    },
    [activeCharacter, setCharacter, syncCharacterToBackend],
  );

  const feed = useCallback(async (): Promise<boolean> => {
    if (!activeCharacter || !companion?.id) return false;
    const def = getCompanionDef(companion.id);
    if (!def) return false;
    const currentEssence = activeCharacter.essence ?? 0;
    const level = companion.level ?? getCompanionLevel(companion.xp ?? 0);
    if (level >= 50) return false;

    const result = feedCompanion({ ...companion, pity }, currentEssence);
    if (result.essenceSpent <= 0) return false;

    const spentChar = await spendEssence(result.essenceSpent);
    if (!spentChar) return false;

    const next = { ...spentChar, companion: result.companion };
    setCharacter(next);
    void syncCharacterToBackend(next);
    return true;
  }, [activeCharacter, companion, pity, setCharacter, spendEssence, syncCharacterToBackend]);

  return {
    companion,
    defs: COMPANION_DEFS,
    unlockedIds,
    canFeed,
    feedCost,
    pity,
    pityThreshold: FEED_PITY_THRESHOLD,
    feed,
    select,
    xpMultiplier,
    essence,
  };
}
