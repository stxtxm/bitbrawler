import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_MISSION_EVENTS,
  countMissionEvents,
  getMissionEventsKey,
  getMissionSeasonId,
  purgeMissionEvents,
  readMissionEvents,
  recordMissionEvent,
} from '../../utils/passMissionEvents';

describe('passMissionEvents', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('enregistre et relit un événement de mission', () => {
    recordMissionEvent('salvage', 'season-a', 'hero', 1000);

    expect(readMissionEvents('season-a', 'hero')).toEqual([{ kind: 'salvage', at: 1000 }]);
  });

  it('isole les événements par saison et par personnage', () => {
    recordMissionEvent('salvage', 'season-a', 'hero', 1);
    recordMissionEvent('streak', 'season-a', 'rival', 2);
    recordMissionEvent('idle_claim', 'season-b', 'hero', 3);

    expect(readMissionEvents('season-a', 'hero').map((e) => e.kind)).toEqual(['salvage']);
    expect(readMissionEvents('season-a', 'rival').map((e) => e.kind)).toEqual(['streak']);
    expect(readMissionEvents('season-b', 'hero').map((e) => e.kind)).toEqual(['idle_claim']);
  });

  it('borne le journal et jette les plus anciens événements', () => {
    for (let i = 0; i < MAX_MISSION_EVENTS + 5; i += 1) {
      recordMissionEvent('fight', 'season-cap', 'hero', i);
    }

    const events = readMissionEvents('season-cap', 'hero');
    expect(events).toHaveLength(MAX_MISSION_EVENTS);
    expect(events[0].at).toBe(5);
    expect(events[events.length - 1].at).toBe(MAX_MISSION_EVENTS + 4);
  });

  it('compte les événements par type', () => {
    recordMissionEvent('salvage', 'season-count', 'hero', 1);
    recordMissionEvent('salvage', 'season-count', 'hero', 2);
    recordMissionEvent('streak', 'season-count', 'hero', 3);

    expect(countMissionEvents('season-count', 'salvage', 'hero')).toBe(2);
    expect(countMissionEvents('season-count', 'streak', 'hero')).toBe(1);
    expect(countMissionEvents('season-count', 'idle_claim', 'hero')).toBe(0);
  });

  it('purge toutes les clés personnage d’une saison sans toucher aux autres', () => {
    recordMissionEvent('salvage', 'season-purge', 'hero', 1);
    recordMissionEvent('salvage', 'season-purge', 'rival', 2);
    recordMissionEvent('salvage', 'season-keep', 'hero', 3);

    purgeMissionEvents('season-purge');

    expect(readMissionEvents('season-purge', 'hero')).toEqual([]);
    expect(readMissionEvents('season-purge', 'rival')).toEqual([]);
    expect(readMissionEvents('season-keep', 'hero')).toHaveLength(1);
  });

  it('fonctionne sans localStorage via un stockage mémoire', () => {
    vi.stubGlobal('localStorage', undefined);

    recordMissionEvent('idle_claim', 'season-memory', 'hero', 42);

    expect(readMissionEvents('season-memory', 'hero')).toEqual([{ kind: 'idle_claim', at: 42 }]);
  });

  it('ignore un journal corrompu', () => {
    localStorage.setItem(getMissionEventsKey('season-broken', 'hero'), '{not-json');

    expect(readMissionEvents('season-broken', 'hero')).toEqual([]);
  });

  it('dérive un identifiant de saison stable au format AAAA-MM', () => {
    expect(getMissionSeasonId(new Date(2026, 2, 15))).toBe('2026-03');
  });
});
