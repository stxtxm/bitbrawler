import { useCallback, useEffect, useMemo, useState } from 'react';
import { CREW_EMOTES, type CrewEmote } from '../config/crewConfig';
import {
  applyCrewAttack,
  createCrew,
  fetchCrew,
  isCrewsTableAvailable,
  isValidCrewEmote,
  joinCrew,
  leaveCrew,
} from '../utils/crewApi';
import { canCrewAttack, getContributionPercent, type Crew, type CrewPoolAttackResult } from '../utils/crewUtils';
import type { Character } from '../types/Character';

export interface UseCrewResult {
  crew: Crew | null;
  available: boolean;
  loading: boolean;
  isFrozen: boolean;
  contributionPercent: number;
  lastEmote: CrewEmote | null;
  emotes: typeof CREW_EMOTES;
  create: (name: string) => Promise<Crew | null>;
  join: (code: string) => Promise<Crew | null>;
  leave: () => Promise<boolean>;
  attack: (damage: number) => Promise<CrewPoolAttackResult | null>;
  shareCode: () => Promise<boolean>;
  sendEmote: (emote: string) => boolean;
  refresh: () => Promise<void>;
}

export interface UseCrewStateDeps {
  activeCharacter: Character | null;
  setCharacter: (character: Character) => void;
  syncCharacterToBackend: (character: Character) => Promise<void>;
}

export function useCrewState({ activeCharacter, setCharacter, syncCharacterToBackend }: UseCrewStateDeps): UseCrewResult {
  const characterId = activeCharacter?.id;
  const crewId = activeCharacter?.crewId;

  const [crew, setCrew] = useState<Crew | null>(null);
  const [available, setAvailable] = useState(true);
  const [loading, setLoading] = useState(false);
  const [lastEmote, setLastEmote] = useState<CrewEmote | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    if (!crewId) {
      setCrew(null);
      return;
    }
    setLoading(true);
    const next = await fetchCrew(crewId);
    setCrew(next);
    setLoading(false);
  }, [crewId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const reachable = await isCrewsTableAvailable();
      if (cancelled) return;
      setAvailable(reachable);
      if (reachable && crewId) {
        setLoading(true);
        const loaded = await fetchCrew(crewId);
        if (cancelled) return;
        setCrew(loaded);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [crewId]);

  const isFrozen = crew ? !canCrewAttack(crew.pool) : false;
  const contributionPercent = useMemo(
    () => getContributionPercent(activeCharacter?.crewContrib ?? 0, crew?.members ?? []),
    [activeCharacter?.crewContrib, crew],
  );

  const create = useCallback(
    async (name: string): Promise<Crew | null> => {
      if (!available || !characterId || !activeCharacter || crewId) return null;
      const next = await createCrew({ name, creatorId: characterId, creatorName: activeCharacter.name });
      if (!next) return null;
      setCrew(next);
      setLastEmote(null);
      const updated: Character = {
        ...activeCharacter,
        crewId: next.id,
        crewContrib: activeCharacter.crewContrib ?? 0,
      };
      setCharacter(updated);
      void syncCharacterToBackend(updated);
      return next;
    },
    [activeCharacter, available, characterId, crewId, setCharacter, syncCharacterToBackend],
  );

  const join = useCallback(
    async (code: string): Promise<Crew | null> => {
      if (!available || !characterId || !activeCharacter || crewId) return null;
      const next = await joinCrew({
        code,
        characterId,
        characterName: activeCharacter.name,
        contribution: activeCharacter.crewContrib ?? 0,
      });
      if (!next) return null;
      setCrew(next);
      setLastEmote(null);
      const updated: Character = {
        ...activeCharacter,
        crewId: next.id,
        crewContrib: activeCharacter.crewContrib ?? 0,
      };
      setCharacter(updated);
      void syncCharacterToBackend(updated);
      return next;
    },
    [activeCharacter, available, characterId, crewId, setCharacter, syncCharacterToBackend],
  );

  const leave = useCallback(async (): Promise<boolean> => {
    if (!available || !characterId || !activeCharacter || !crew) return false;
    const left = await leaveCrew(characterId);
    if (!left) return false;
    setCrew(null);
    setLastEmote(null);
    const updated: Character = { ...activeCharacter, crewId: undefined, crewContrib: 0 };
    setCharacter(updated);
    void syncCharacterToBackend(updated);
    return true;
  }, [activeCharacter, available, characterId, crew, setCharacter, syncCharacterToBackend]);

  const attack = useCallback(
    async (damage: number): Promise<CrewPoolAttackResult | null> => {
      if (!crew || !characterId || !activeCharacter || isFrozen) return null;
      const result = await applyCrewAttack({ crewId: crew.id, characterId, damage });
      if (!result) return null;
      setCrew({
        ...crew,
        pool: result.pool,
        members: crew.members.map((member) =>
          member.id === characterId
            ? { ...member, contribution: member.contribution + result.damageDealt }
            : member,
        ),
      });
      const updated: Character = {
        ...activeCharacter,
        crewContrib: (activeCharacter.crewContrib ?? 0) + result.damageDealt,
      };
      setCharacter(updated);
      void syncCharacterToBackend(updated);
      return result;
    },
    [activeCharacter, characterId, crew, isFrozen, setCharacter, syncCharacterToBackend],
  );

  const shareCode = useCallback(async (): Promise<boolean> => {
    const code = crew?.inviteCode;
    if (!code || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false;
    try {
      await navigator.clipboard.writeText(code);
      return true;
    } catch {
      return false;
    }
  }, [crew?.inviteCode]);

  const sendEmote = useCallback((emote: string): boolean => {
    if (!crew || !isValidCrewEmote(emote)) return false;
    setLastEmote(emote);
    return true;
  }, [crew]);

  return {
    crew,
    available,
    loading,
    isFrozen,
    contributionPercent,
    lastEmote,
    emotes: CREW_EMOTES,
    create,
    join,
    leave,
    attack,
    shareCode,
    sendEmote,
    refresh,
  };
}
