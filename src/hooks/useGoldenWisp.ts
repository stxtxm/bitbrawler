import { useCallback, useEffect, useRef, useState } from 'react';
import { GAME_RULES } from '../config/gameRules';
import { useGame } from '../context/GameContext';
import { claimWispReward, recordWispFight, shouldSpawnWisp } from '../utils/goldenWispUtils';

const { ESSENCE_REWARD, VISIBLE_MS } = GAME_RULES.GOLDEN_WISP;

export interface UseGoldenWispResult {
  wispVisible: boolean;
  onFightStart: () => void;
  onWispTap: () => boolean;
  onFightEnd: () => void;
}

export function useGoldenWisp(characterId?: string): UseGoldenWispResult {
  const { addEssence } = useGame();
  const [wispVisible, setWispVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearWispTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hideWisp = useCallback(() => {
    clearWispTimer();
    setWispVisible(false);
  }, [clearWispTimer]);

  const onFightStart = useCallback(() => {
    if (!characterId) return;
    clearWispTimer();
    if (shouldSpawnWisp(characterId)) {
      recordWispFight(characterId, Date.now(), true);
      setWispVisible(true);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setWispVisible(false);
      }, VISIBLE_MS);
      return;
    }
    setWispVisible(false);
    recordWispFight(characterId, Date.now(), false);
  }, [characterId, clearWispTimer]);

  const onWispTap = useCallback((): boolean => {
    if (!characterId || !wispVisible) return false;
    if (typeof addEssence !== 'function') return false;
    if (!claimWispReward(characterId)) return false;
    hideWisp();
    void Promise.resolve(addEssence(ESSENCE_REWARD)).catch(() => undefined);
    return true;
  }, [addEssence, characterId, hideWisp, wispVisible]);

  const onFightEnd = useCallback(() => {
    hideWisp();
  }, [hideWisp]);

  useEffect(() => {
    hideWisp();
    return () => clearWispTimer();
  }, [characterId, hideWisp, clearWispTimer]);

  return { wispVisible, onFightStart, onWispTap, onFightEnd };
}
