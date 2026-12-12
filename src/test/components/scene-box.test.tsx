import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const perf = { low: false };
const idleCapture = vi.hoisted(() => ({ appearance: undefined as unknown }));
const spriteCapture = vi.hoisted(() => ({ appearance: undefined as unknown }));

vi.mock('../../hooks/useLowPerformanceMode', () => ({
  useLowPerformanceMode: () => perf.low,
}));

vi.mock('../../components/IdleRunnerScene', () => ({
  IdleRunnerScene: (props: { appearance?: unknown }) => {
    idleCapture.appearance = props.appearance;
    return <div data-testid="idle-runner-scene">IDLE SCENE</div>;
  },
}));

vi.mock('../../components/sprite/SpriteCanvas', () => ({
  SpriteCanvas: (props: { appearance?: unknown }) => {
    spriteCapture.appearance = props.appearance;
    return <div className="pixel-character" data-testid="sprite-canvas" />;
  },
}));

import { BIOME_LIGHTING } from '../../components/arena/sceneLighting';
import { SceneBox } from '../../components/arena/SceneBox';
import type { ArenaIdleViewModel } from '../../components/arena/arenaTypes';
import { clearCosmetics, equipCosmetic, grantCosmetic } from '../../utils/cosmeticStorage';
import type { Character } from '../../types/Character';

const baseCharacter: Character = {
  id: 'hero-id',
  seed: 'hero-seed',
  name: 'Test Hero',
  gender: 'male',
  level: 3,
  experience: 120,
  strength: 8,
  vitality: 7,
  dexterity: 6,
  luck: 5,
  intelligence: 4,
  focus: 5,
  hp: 44,
  maxHp: 56,
  wins: 2,
  losses: 1,
  fightsLeft: 3,
  lastFightReset: 0,
};

const styledCharacter: Character = {
  ...baseCharacter,
  appearance: {
    skinColor: '#f0c090',
    hairColor: '#111111',
    shirtColor: '#222222',
    pantsColor: '#333333',
    eyeColor: '#000000',
  },
};

const bossSlayer: Character = {
  ...baseCharacter,
  bossProgress: {
    bossId: 'void_titan',
    attacksLeft: 4,
    lastAttackReset: 0,
    bossHp: 0,
    bossMaxHp: 7008,
    bossLevel: 31,
    totalKills: 1,
    firstEncounterAt: 1,
  },
};

const mountainExplorer: Character = {
  ...bossSlayer,
  level: 58,
  bossProgresses: {
    void_titan: { totalKills: 1 },
    stone_colossus: { totalKills: 1, bossId: 'stone_colossus' },
  },
} as Character;

const frostpeakExplorer: Character = {
  ...bossSlayer,
  level: 60,
  bossProgresses: {
    void_titan: { totalKills: 1 },
    stone_colossus: { totalKills: 1, bossId: 'stone_colossus' },
    abyssal_monarch: { totalKills: 1, bossId: 'abyssal_monarch' },
  },
} as Character;

const idle: ArenaIdleViewModel = {
  currentMonster: 'goblin',
  scenePhase: 'running',
  lastCombatResult: null,
  lastCombatXp: 18,
  offlineGains: null,
  clearOfflineGains: vi.fn(),
  currentStreak: 6,
  streakMilestone: null,
  efficiency: 1.2,
  xpPerMinute: 12,
  essencePerMinute: null,
  powerRatio: 1.4,
  remainingSeconds: 125,
  recentLevelUp: null,
  idleFightsCount: 4,
  totalKills: 9,
  efficiencyData: {
    powerRatio: 1.4,
    efficiency: 1.2,
    effectiveInterval: 8,
    xpPerMinute: 12,
    essencePerMinute: 0,
    streakBonus: 0,
    streakMilestone: null,
    nextLevelTime: 125,
    speedEfficiency: 1,
    statEssenceMultiplier: 1,
  },
};

const getBox = (container: HTMLElement) => {
  const box = container.querySelector('.scene-box');
  if (!(box instanceof HTMLElement)) throw new Error('missing .scene-box');
  return box;
};

describe('SceneBox v2 — ombre portée + éclairage biome', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T12:00:00Z'));
    perf.low = false;
    clearCosmetics();
    localStorage.clear();
    idleCapture.appearance = undefined;
    spriteCapture.appearance = undefined;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('se rend sans GameProvider (composant props-only)', () => {
    const { container } = render(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode idle={idle} />,
    );

    expect(container.querySelector('.scene-box')).toBeTruthy();
    expect(screen.getByTestId('idle-runner-scene')).toBeInTheDocument();
  });

  it('expose les variables d’éclairage du biome et un calque de lumière dédié', () => {
    const { container } = render(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode idle={idle} />,
    );

    const box = getBox(container);
    const lighting = container.querySelector('.scene-lighting');

    expect(box).toHaveAttribute('data-biome', 'plains');
    expect(box.style.getPropertyValue('--scene-tint')).toBe(BIOME_LIGHTING.plains.tint);
    expect(box.style.getPropertyValue('--scene-shadow-spread')).toBe(BIOME_LIGHTING.plains.shadowSpread);
    expect(box.style.getPropertyValue('--scene-shadow-color')).toContain(BIOME_LIGHTING.plains.shadowRgb);
    expect(lighting).not.toBeNull();
    expect(lighting).toHaveAttribute('data-biome', 'plains');
  });

  it('fait suivre l’éclairage au biome selon la progression boss', () => {
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    try {
      const volcanic = render(
        <SceneBox character={bossSlayer} effectiveCharacter={bossSlayer} pveMode idle={idle} />,
      );
      const volcanicBox = getBox(volcanic.container);
      expect(volcanicBox).toHaveAttribute('data-biome', 'volcanic');
      expect(volcanicBox.style.getPropertyValue('--scene-tint')).toBe(BIOME_LIGHTING.volcanic.tint);

      const mountain = render(
        <SceneBox character={mountainExplorer} effectiveCharacter={mountainExplorer} pveMode idle={idle} />,
      );
      const mountainBox = getBox(mountain.container);
      expect(mountainBox).toHaveAttribute('data-biome', 'mountain');
      expect(mountainBox.style.getPropertyValue('--scene-tint')).toBe(BIOME_LIGHTING.mountain.tint);

      const frostpeak = render(
        <SceneBox character={frostpeakExplorer} effectiveCharacter={frostpeakExplorer} pveMode idle={idle} />,
      );
      const frostpeakBox = getBox(frostpeak.container);
      expect(frostpeakBox).toHaveAttribute('data-biome', 'abyssal');
      expect(frostpeakBox.style.getPropertyValue('--scene-tint')).toBe(BIOME_LIGHTING.abyssal.tint);
    } finally {
      vi.useRealTimers();
    }
  });

  it('déclare une ombre portée sous le combattant PvP, pilotée par les variables du biome', () => {
    const { container } = render(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode={false} idle={idle} />,
    );

    const wrap = container.querySelector('.fighter-character-wrap');
    const shadow = wrap?.querySelector('.scene-ground-shadow');

    expect(wrap).not.toBeNull();
    expect(shadow).not.toBeNull();
    expect(getBox(container).style.getPropertyValue('--scene-shadow-color')).toContain(
      BIOME_LIGHTING.plains.shadowRgb,
    );
  });

  it('laisse le runner PvE gérer l’ombre (pas de doublon) tout en publiant les variables', () => {
    const { container } = render(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode idle={idle} />,
    );

    expect(screen.getByTestId('idle-runner-scene')).toBeInTheDocument();
    expect(container.querySelector('.scene-ground-shadow')).toBeNull();
    expect(getBox(container).style.getPropertyValue('--scene-shadow-color')).not.toBe('');
  });

  it('réduit les effets sans casser le rendu en mode faible performance', () => {
    perf.low = false;
    const rich = render(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode idle={idle} />,
    );
    const richShadow = getBox(rich.container).style.getPropertyValue('--scene-shadow-color');
    rich.unmount();

    perf.low = true;
    const reduced = render(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode idle={idle} />,
    );
    const reducedBox = getBox(reduced.container);

    expect(reducedBox).toHaveClass('scene-low-perf');
    expect(reducedBox).toHaveAttribute('data-low-perf', 'true');
    expect(screen.getByTestId('idle-runner-scene')).toBeInTheDocument();
    const lighting = reduced.container.querySelector('.scene-lighting');
    expect(lighting).toHaveAttribute('data-low-perf', 'true');
    expect(reducedBox.style.getPropertyValue('--scene-shadow-color')).not.toBe(richShadow);
  });

  it('préserve l’instance DOM IdleRunnerScene lors des bascules PVE → PVP → PVE', () => {
    const ui = render(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode idle={idle} />,
    );
    const pveNodeBefore = screen.getByTestId('idle-runner-scene');

    ui.rerender(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode={false} idle={idle} />,
    );
    expect(ui.container.querySelector('.scene-ground-shadow')).not.toBeNull();
    expect(ui.container.querySelector('.scene-layer-pve')?.classList.contains('is-hidden')).toBe(true);

    ui.rerender(
      <SceneBox character={baseCharacter} effectiveCharacter={baseCharacter} pveMode idle={idle} />,
    );
    const pveNodeAfter = screen.getByTestId('idle-runner-scene');
    expect(pveNodeAfter).toBe(pveNodeBefore);
    expect(ui.container.querySelector('.scene-ground-shadow')).toBeNull();
    expect(ui.container.querySelector('.scene-layer-pve')?.classList.contains('is-active')).toBe(true);
  });

  it('ne change rien au rendu quand aucun cosmétique n’est équipé', () => {
    const { container } = render(
      <SceneBox
        character={styledCharacter}
        effectiveCharacter={styledCharacter}
        pveMode={false}
        idle={idle}
      />,
    );

    const wrap = container.querySelector('.fighter-character-wrap');
    expect(wrap).not.toBeNull();
    expect(wrap?.classList.contains('cosmetic-frame')).toBe(false);
    expect(wrap?.hasAttribute('data-cosmetic-frame')).toBe(false);
    expect(spriteCapture.appearance).toEqual(styledCharacter.appearance);
  });

  it('surcharge l’apparence PvP avec la palette d’avatar équipée en conservant les autres couleurs', () => {
    grantCosmetic('hero-id', 'avatar_ember');
    equipCosmetic('hero-id', 'avatar_ember');

    render(
      <SceneBox
        character={styledCharacter}
        effectiveCharacter={styledCharacter}
        pveMode={false}
        idle={idle}
      />,
    );

    expect(spriteCapture.appearance).toEqual({
      skinColor: '#f0c090',
      hairColor: '#c0392b',
      shirtColor: '#b03a3a',
      pantsColor: '#2f3b4a',
      eyeColor: '#000000',
    });
  });

  it('applique la même palette d’avatar au runner PvE', () => {
    grantCosmetic('hero-id', 'avatar_frost');
    equipCosmetic('hero-id', 'avatar_frost');

    render(
      <SceneBox
        character={styledCharacter}
        effectiveCharacter={styledCharacter}
        pveMode
        idle={idle}
      />,
    );

    expect(idleCapture.appearance).toMatchObject({
      skinColor: '#f0c090',
      hairColor: '#a8d8ea',
      shirtColor: '#3f6f9f',
      pantsColor: '#2b2f3a',
      eyeColor: '#000000',
    });
  });

  it('applique le cadre de nom équipé via une classe CSS dédiée', () => {
    grantCosmetic('hero-id', 'frame_gold');
    equipCosmetic('hero-id', 'frame_gold');

    const { container } = render(
      <SceneBox
        character={styledCharacter}
        effectiveCharacter={styledCharacter}
        pveMode={false}
        idle={idle}
      />,
    );

    const wrap = container.querySelector('.fighter-character-wrap');
    expect(wrap?.classList.contains('cosmetic-frame')).toBe(true);
    expect(wrap?.classList.contains('cosmetic-frame-epic')).toBe(true);
    expect(wrap).toHaveAttribute('data-cosmetic-frame', 'frame_gold');
  });
});
