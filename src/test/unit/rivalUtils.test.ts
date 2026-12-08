import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  RIVAL_LEVEL_TOLERANCE,
  RIVAL_MAX_AGE_MS,
  RIVAL_STORAGE_KEY,
  assignRival,
  clearRival,
  getRival,
  getRivalHeadline,
  isRivalOvertaking,
  isRivalStale,
  recordRivalFight,
  selectRivalCandidate,
  type RivalCandidate,
  type RivalState,
} from '../../utils/rivalUtils';

const NOW = Date.UTC(2026, 11, 8, 12, 0, 0);

const CANDIDATE = {
  id: 'bot-kael',
  name: 'Kael',
  seed: 'seed-kael',
  gender: 'male',
  level: 12,
} satisfies RivalCandidate;

const makeCandidate = (overrides: Partial<RivalCandidate> = {}): RivalCandidate => ({
  ...CANDIDATE,
  ...overrides,
});

const makeRival = (overrides: Partial<RivalState> = {}): RivalState => ({
  id: CANDIDATE.id,
  name: CANDIDATE.name,
  seed: CANDIDATE.seed,
  gender: CANDIDATE.gender,
  level: CANDIDATE.level,
  wins: 0,
  losses: 0,
  assignedAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

const POOL: RivalCandidate[] = [
  { id: 'a', name: 'Astra', seed: 'sa', gender: 'female', level: 10 },
  { id: 'b', name: 'Brak', seed: 'sb', gender: 'male', level: 10 },
  { id: 'c', name: 'Cyr', seed: 'sc', gender: 'male', level: 11 },
  { id: 'd', name: 'Dune', seed: 'sd', gender: 'female', level: 9 },
];

describe('rivalUtils', () => {
  beforeEach(() => {
    localStorage.clear();
    clearRival();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('stockage', () => {
    it('persiste le rival assigné sous la clé dédiée', () => {
      const rival = assignRival(CANDIDATE, NOW);
      const raw = localStorage.getItem(RIVAL_STORAGE_KEY);

      expect(raw).not.toBeNull();
      expect(JSON.parse(raw as string)).toEqual(rival);
      expect(getRival()).toEqual(rival);
    });

    it('retourne null sans sauvegarde', () => {
      expect(getRival()).toBeNull();
    });

    it('supprime le rival sauvegardé', () => {
      assignRival(CANDIDATE, NOW);
      clearRival();

      expect(getRival()).toBeNull();
      expect(localStorage.getItem(RIVAL_STORAGE_KEY)).toBeNull();
    });

    it('ignore une sauvegarde corrompue ou invalide', () => {
      localStorage.setItem(RIVAL_STORAGE_KEY, '{not-json');
      expect(getRival()).toBeNull();

      localStorage.setItem(RIVAL_STORAGE_KEY, JSON.stringify({ id: 'x', name: 'Y' }));
      expect(getRival()).toBeNull();

      localStorage.setItem(
        RIVAL_STORAGE_KEY,
        JSON.stringify({ ...makeRival(), gender: 'robot' }),
      );
      expect(getRival()).toBeNull();
    });

    it('assainit les valeurs numériques aberrantes', () => {
      localStorage.setItem(
        RIVAL_STORAGE_KEY,
        JSON.stringify({
          ...makeRival(),
          level: 0,
          wins: -4,
          losses: 2.8,
          assignedAt: 'nope',
          updatedAt: NOW,
        }),
      );

      expect(getRival()).toMatchObject({
        level: 1,
        wins: 0,
        losses: 2,
        assignedAt: 0,
        updatedAt: NOW,
      });
    });

    it('ne crash pas quand localStorage est indisponible (fallback mémoire)', () => {
      vi.stubGlobal('localStorage', undefined);

      expect(getRival()).toBeNull();
      const rival = assignRival(CANDIDATE, NOW);
      expect(getRival()).toEqual(rival);

      const updated = recordRivalFight(rival, true, NOW + 1000);
      expect(getRival()).toEqual(updated);

      clearRival();
      expect(getRival()).toBeNull();
    });

    it('bascule en mémoire quand localStorage refuse l’écriture (mode privé)', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota exceeded');
      });

      const rival = assignRival(CANDIDATE, NOW);

      expect(localStorage.getItem(RIVAL_STORAGE_KEY)).toBeNull();
      expect(getRival()).toEqual(rival);
    });
  });

  describe('assignRival', () => {
    it('utilise le seed comme identifiant quand le candidat n’a pas d’id', () => {
      const rival = assignRival(makeCandidate({ id: undefined }), NOW);

      expect(rival.id).toBe(CANDIDATE.seed);
      expect(getRival()?.id).toBe(CANDIDATE.seed);
    });

    it('réinitialise le H2H quand un autre rival est assigné', () => {
      const first = recordRivalFight(assignRival(CANDIDATE, NOW), true, NOW + 1);
      expect(first.losses).toBe(1);

      const second = assignRival(
        makeCandidate({ id: 'bot-vex', name: 'Vex', seed: 'seed-vex' }),
        NOW + 2,
      );

      expect(second.wins).toBe(0);
      expect(second.losses).toBe(0);
      expect(second.assignedAt).toBe(NOW + 2);
    });

    it('préserve le H2H et assignedAt quand le même rival est réassigné', () => {
      const first = recordRivalFight(assignRival(CANDIDATE, NOW), true, NOW + 10);
      const again = assignRival(makeCandidate({ level: 13 }), NOW + 20);

      expect(again.wins).toBe(first.wins);
      expect(again.losses).toBe(first.losses);
      expect(again.assignedAt).toBe(NOW);
      expect(again.updatedAt).toBe(NOW + 20);
      expect(again.level).toBe(13);
    });
  });

  describe('recordRivalFight', () => {
    it('compte une défaite du rival quand le joueur gagne', () => {
      const updated = recordRivalFight(makeRival(), true, NOW + 5);

      expect(updated.wins).toBe(0);
      expect(updated.losses).toBe(1);
      expect(updated.updatedAt).toBe(NOW + 5);
    });

    it('compte une victoire du rival quand le joueur perd', () => {
      const updated = recordRivalFight(makeRival(), false, NOW + 5);

      expect(updated.wins).toBe(1);
      expect(updated.losses).toBe(0);
    });

    it('persiste le H2H mis à jour sans muter l’entrée', () => {
      const rival = makeRival();
      const updated = recordRivalFight(rival, false, NOW + 5);

      expect(rival.wins).toBe(0);
      expect(rival.updatedAt).toBe(NOW);
      expect(getRival()).toEqual(updated);
    });
  });

  describe('getRivalHeadline', () => {
    it('affiche le nom et le record du rival face au joueur', () => {
      expect(getRivalHeadline(makeRival({ wins: 3, losses: 2 }))).toBe(
        'RIVAL: Kael (3-2 contre toi)',
      );
    });

    it('affiche seulement le nom sans aucun combat', () => {
      expect(getRivalHeadline(makeRival())).toBe('RIVAL: Kael');
    });
  });

  describe('isRivalOvertaking', () => {
    it('est faux sans combat, à égalité ou quand le joueur mène', () => {
      expect(isRivalOvertaking(makeRival())).toBe(false);
      expect(isRivalOvertaking(makeRival({ wins: 2, losses: 2 }))).toBe(false);
      expect(isRivalOvertaking(makeRival({ wins: 2, losses: 3 }))).toBe(false);
    });

    it('est vrai quand le rival mène le H2H', () => {
      expect(isRivalOvertaking(makeRival({ wins: 3, losses: 2 }))).toBe(true);
    });
  });

  describe('isRivalStale', () => {
    it('considère un rival absent comme périmé', () => {
      expect(isRivalStale(null, CANDIDATE.level, NOW)).toBe(true);
    });

    it('garde un rival du même niveau récent', () => {
      expect(isRivalStale(makeRival({ level: 12 }), 12, NOW)).toBe(false);
      expect(isRivalStale(makeRival({ level: 12 - RIVAL_LEVEL_TOLERANCE }), 12, NOW)).toBe(false);
      expect(isRivalStale(makeRival({ level: 12 + RIVAL_LEVEL_TOLERANCE }), 12, NOW)).toBe(false);
    });

    it('périme un rival trop éloigné en niveau', () => {
      expect(isRivalStale(makeRival({ level: 12 - RIVAL_LEVEL_TOLERANCE - 1 }), 12, NOW)).toBe(true);
      expect(isRivalStale(makeRival({ level: 12 + RIVAL_LEVEL_TOLERANCE + 1 }), 12, NOW)).toBe(true);
    });

    it('périme un rival sans activité récente', () => {
      expect(isRivalStale(makeRival({ updatedAt: NOW - RIVAL_MAX_AGE_MS }), 12, NOW)).toBe(true);
      expect(isRivalStale(makeRival({ updatedAt: NOW - RIVAL_MAX_AGE_MS + 1 }), 12, NOW)).toBe(false);
    });
  });

  describe('selectRivalCandidate', () => {
    it('ne retient que les candidats du même niveau', () => {
      const picked = selectRivalCandidate(POOL, 10, 'seed');

      expect(picked).not.toBeNull();
      expect(picked?.level).toBe(10);
    });

    it('retourne null quand aucun candidat n’a le même niveau', () => {
      expect(selectRivalCandidate(POOL, 42, 'seed')).toBeNull();
      expect(selectRivalCandidate([], 10, 'seed')).toBeNull();
    });

    it('est déterministe et indépendant de l’ordre du pool', () => {
      const first = selectRivalCandidate(POOL, 10, 'stable-seed');
      const shuffled = [POOL[2], POOL[0], POOL[3], POOL[1]];

      expect(selectRivalCandidate(shuffled, 10, 'stable-seed')).toEqual(first);
      expect(selectRivalCandidate(POOL, 10, 'stable-seed')).toEqual(first);
    });

    it('varie le tirage selon le seed', () => {
      const picks = new Set(
        Array.from({ length: 32 }, (_, index) => selectRivalCandidate(POOL, 10, `seed-${index}`)?.id),
      );

      expect(picks.size).toBeGreaterThan(1);
    });
  });
});
