import { useGame } from '../context/GameContext';
import { useCrewState } from './useCrewState';

export type { UseCrewResult } from './useCrewState';

export function useCrew() {
  const { activeCharacter, setCharacter, syncCharacterToBackend } = useGame();
  return useCrewState({ activeCharacter, setCharacter, syncCharacterToBackend });
}
