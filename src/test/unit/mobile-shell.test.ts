import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

/**
 * Garde-fous de la coque mobile bord à bord (docs/MOBILE_UI.md).
 *
 * Bug d'origine : sur Pixel 9A en PWA, un cadre noir entourait l'app
 * (.App padding 6px + .container 94% + marge + bordure). jsdom ne résout pas
 * le SCSS, donc on vérifie la source (même pattern que
 * mobile-feel-animations.test.ts). Si un de ces tests casse, relire
 * docs/MOBILE_UI.md avant de « corriger » le test.
 */

const read = (file: string) => readFileSync(file, 'utf8');
const SHELL = read('src/styles/base/_mobile-shell.scss');
const MAIN = read('src/styles/main.scss');
const VARIABLES = read('src/styles/_variables.scss');
const EQUIPMENT = read('src/styles/pages/_arena-equipment.scss');
const ARENA_SCSS = read('src/styles/pages/_arena.scss');
const ANIMATIONS = read('src/styles/base/_animations.scss');

describe('mobile shell — bord à bord', () => {
  it('est importé en DERNIER par main.scss (doit gagner sur les règles de page)', () => {
    const uses = MAIN.match(/@use '[^']+'/g) ?? [];
    expect(uses[uses.length - 1]).toBe("@use 'base/mobile-shell'");
  });

  it('retire padding/marge/bordure de .App et .container en mobile', () => {
    expect(SHELL).toMatch(/\.App\s*\{\s*padding:\s*0;/);
    const container = SHELL.slice(SHELL.indexOf('.App > .container.retro-container'));
    expect(container).toMatch(/width:\s*100%/);
    expect(container).toMatch(/margin:\s*0;/);
    expect(container).toMatch(/border:\s*0;/);
  });

  it('gère les encoches et la barre de gestes via safe-area dans le conteneur', () => {
    for (const side of ['top', 'right', 'bottom', 'left']) {
      expect(SHELL).toContain(`var(--safe-${side})`);
      expect(SHELL).toContain(`env(safe-area-inset-${side}`);
    }
  });

  it('verrouille arène et classement sur exactement 100dvh', () => {
    expect(SHELL).toMatch(/\.container\.arena-container[\s\S]*?height:\s*100dvh/);
    expect(SHELL).toContain('.container.rankings-page');
  });
});

describe('mobile shell — couleur système', () => {
  const appBg = VARIABLES.match(/\$app-bg:\s*(#[0-9a-fA-F]{6})/)?.[1];

  it('définit $app-bg', () => {
    expect(appBg).toBeDefined();
  });

  it('manifest.json et index.html utilisent la même couleur que le fond de l’app', () => {
    const manifest = JSON.parse(read('public/manifest.json'));
    expect(manifest.theme_color).toBe(appBg);
    expect(manifest.background_color).toBe(appBg);
    expect(read('index.html')).toContain(`<meta name="theme-color" content="${appBg}"`);
  });

  it('viewport-fit=cover reste présent (sinon pas de safe-area sur Android/iOS)', () => {
    expect(read('index.html')).toContain('viewport-fit=cover');
  });
});

describe('mobile shell — modales et transitions', () => {
  it('les grands panneaux sont des bottom-sheets pleine largeur', () => {
    for (const overlay of ['.inventory-overlay', '.settings-overlay', '.home-notes-overlay', '.session-wrap-overlay']) {
      expect(SHELL).toContain(overlay);
    }
    expect(SHELL).toMatch(/align-items:\s*flex-end/);
  });

  it('pas de backdrop-filter sur les overlays mobiles (coût GPU sur la scène animée)', () => {
    expect(SHELL).toMatch(/\.retro-modal-overlay\s*\{\s*backdrop-filter:\s*none;/);
  });

  it('un keyframe distinct par mode d’arène (relance sans démonter)', () => {
    for (const mode of ['pve', 'pvp', 'boss']) {
      expect(SHELL).toMatch(new RegExp(`\\[data-mode='${mode}'\\]\\s*\\{\\s*animation-name:`));
    }
    expect(read('src/pages/Arena.tsx')).toContain('data-mode={combat.mode}');
  });

  it('pageEnter finit sur transform: none (pas de repère parasite pour position: fixed)', () => {
    const block = ANIMATIONS.slice(ANIMATIONS.indexOf('@keyframes pageEnter'));
    const to = block.slice(block.indexOf('to {'), block.indexOf('}', block.indexOf('to {')));
    expect(to).toContain('transform: none');
  });

  it('respecte prefers-reduced-motion', () => {
    expect(SHELL).toContain('prefers-reduced-motion: reduce');
  });
});

describe('overlay d’équipement — régressions de chevauchement', () => {
  it('le bloc Loadout v2 est préfixé .inventory-modal (spécificité suffisante)', () => {
    expect(EQUIPMENT).toContain('Loadout v2');
    expect(EQUIPMENT.slice(EQUIPMENT.indexOf('Loadout v2'))).toMatch(/\.inventory-modal\s*\{/);
  });

  it('le bouton retirer reste dans le slot avec une cible tactile ≥ 24px', () => {
    const v2 = EQUIPMENT.slice(EQUIPMENT.indexOf('Loadout v2'));
    const btn = v2.slice(v2.indexOf('.inv-unequip-btn'));
    expect(btn).toMatch(/width:\s*24px/);
    expect(btn).toMatch(/top:\s*2px/);
  });

  it('les icônes des compteurs idle n’ont plus line-height: 0 (chevauchait le libellé)', () => {
    const block = ARENA_SCSS.slice(ARENA_SCSS.indexOf('.compact-stat-icon {'));
    expect(block.slice(0, block.indexOf('}'))).not.toMatch(/line-height:\s*0;/);
  });
});

describe('mobile shell — pas de fondu au noir sur l’arène', () => {
  it('les keyframes de mode n’animent pas l’opacité', () => {
    const frames = SHELL.match(/@keyframes modeEnter\w+[^\n]*/g) ?? [];
    expect(frames).toHaveLength(3);
    for (const f of frames) expect(f).not.toContain('opacity');
  });
});

describe('mobile shell — hiérarchie de l’arène (Pixel 9a)', () => {
  it('donne la priorité de hauteur à la scène PVE, bornée pour ne pas écraser les stats', () => {
    const block = SHELL.slice(SHELL.indexOf('.scene-box.scene-box-pve'));
    expect(block.slice(0, block.indexOf('}'))).toMatch(/flex:\s*1 1 auto/);
    // Plafond explicite : sans lui, la scène absorbait tout l'écran et
    // réduisait le panneau de stats à ~10px (constaté en capture Pixel 9a).
    expect(block.slice(0, block.indexOf('}'))).toMatch(/max-height:\s*40svh/);
  });

  it('les stats deviennent secondaires et défilent', () => {
    const block = SHELL.slice(SHELL.indexOf('.stats-panel.stats-panel-pve'));
    expect(block.slice(0, block.indexOf('}'))).toMatch(/overflow-y:\s*auto/);
  });

  it('le boost idle reste en 2 colonnes compactes sur mobile', () => {
    const block = SHELL.slice(SHELL.indexOf('.idle-boost-panel {'));
    expect(block.slice(0, block.indexOf('}'))).toMatch(/gap:\s*4px/);
    expect(SHELL).toMatch(/\.idle-boost-cards\s*\{\s*grid-template-columns:\s*repeat\(2/);
  });
});

describe('mobile shell — géométrie des dialogs', () => {
  it('toute modale est bornée par la hauteur réellement visible', () => {
    const block = SHELL.slice(SHELL.indexOf('    .retro-modal {'));
    expect(block.slice(0, block.indexOf('}'))).toMatch(/max-height:\s*calc\(var\(--app-h, 100dvh\)/);
  });

  it('les feuilles gardent un corps défilable et un en-tête fixe', () => {
    expect(SHELL).toMatch(/\.inventory-shop-tab,[\s\S]*?\.settings-body\s*\{[^}]*overflow-y:\s*auto/);
    expect(SHELL).toMatch(/> \.inventory-tabs\s*\{[^}]*flex:\s*0 0 auto/);
  });

  it('le combat respecte aussi les safe-areas et la hauteur visible', () => {
    const block = SHELL.slice(SHELL.indexOf('    .combat-modal {'));
    expect(block.slice(0, block.indexOf('}'))).toMatch(/max-height:\s*100%/);
    expect(SHELL).toMatch(/\.combat-overlay\s*\{[^}]*padding:/);
  });

  it('le popup retour en jeu est un dialog viewport sans double scroll', () => {
    const idle = read('src/styles/components/_idle-runner.scss');
    const overlay = idle.slice(idle.indexOf('.offline-gains-overlay'));
    const overlayHead = overlay.slice(0, overlay.indexOf('}'));
    expect(overlayHead).toMatch(/position:\s*fixed/);
    expect(overlayHead).toMatch(/inset:\s*0/);
    // L'overlay porte le scroll : le panneau n'en crée pas un second.
    expect(overlayHead).toContain('overflow-y: auto');

    const popup = idle.slice(idle.indexOf('.idle-offline-notification'));
    const popupHead = popup.slice(0, popup.indexOf('}'));
    expect(popupHead).toMatch(/margin:\s*auto/);
    expect(popupHead).toContain('overflow: hidden');
    expect(popupHead).not.toContain('overflow-y: auto');
    expect(popupHead).not.toMatch(/max-height:\s*calc/);
    expect(popup).not.toMatch(/min-width:\s*80vw/);
  });

  it('le Return Ritual scrolle par l’overlay, jamais par le panneau', () => {
    const block = SHELL.slice(SHELL.indexOf('.return-ritual-overlay'));
    const overlayHead = block.slice(0, block.indexOf('}'));
    expect(overlayHead).toContain('overflow-y: auto');
    expect(overlayHead).toMatch(/align-items:\s*flex-start/);

    const modal = block.slice(block.indexOf('.return-ritual-modal'));
    const modalHead = modal.slice(0, modal.indexOf('}'));
    expect(modalHead).toMatch(/margin:\s*auto/);
    expect(modalHead).toContain('overflow: hidden');
    expect(modalHead).not.toContain('overflow-y: auto');
    expect(modalHead).not.toMatch(/max-height:\s*min/);
  });

  it('le CTA RÉCLAMER ne porte pas de text-shadow (police bitmap doublée)', () => {
    expect(SHELL).toMatch(/\.button\.primary-btn\.return-ritual-claim\s*\{[^}]*text-shadow:\s*none/);
  });

  it('aucun @keyframes glowPulse concurrent (contour texte sur les CTA)', () => {
    const intro = read('src/styles/components/_combat-intro.scss');
    // `glowPulse` (box-shadow) vit dans base/_animations.scss. Un second
    // keyframes du même nom dans _combat-intro.scss gagnait au cascade et
    // appliquait un contour noir au bouton RÉCLAMER.
    expect(intro).not.toMatch(/@keyframes\s+glowPulse\b/);
    expect(intro).toMatch(/@keyframes\s+combatTitleGlowPulse\b/);
  });

  it('le dialog retour en jeu passe au-dessus des FX de dégâts', () => {
    const idle = read('src/styles/components/_idle-runner.scss');
    const block = idle.slice(idle.indexOf('.idle-offline-notification'));
    const head = block.slice(0, block.indexOf('}'));
    expect(head).toMatch(/z-index:\s*40/);
    // Les particules (texte de dégâts) sont en dessous.
    const particleZ = Number(idle.match(/\.particle\s*\{[^}]*z-index:\s*([0-9]+)/)?.[1] ?? NaN);
    expect(particleZ).toBeLessThan(40);
  });

  it('l’inventaire occupe tout l’écran, comme le Shop et la Fusion', () => {
    expect(SHELL).toMatch(/inventory-overlay > \.retro-modal\s*\{[^}]*min-height:\s*calc\(var\(--app-h/);
  });

  it('le PvP mobile garde la scène prioritaire, tout visible sans scroll du panneau', () => {
    // Plus de plafond qui forçait le panneau à défiler derrière lui-même :
    // le journal défile en interne, le reste tient à l'écran.
    expect(ARENA_SCSS).not.toMatch(/\.action-panel-pvp\s*\{[^}]*max-height:\s*min\(52%/);
    expect(ARENA_SCSS).toMatch(/\.action-panel-pvp\s*\{[^}]*overflow:\s*visible/);
    // La nav reste collée en bas du panneau (spécificité mobile-shell).
    expect(SHELL).toMatch(/\.action-panel-pvp\s*\{[\s\S]*?\.arena-bottom-tabs\s*\{[^}]*position:\s*sticky/);
  });

  it('aucun conseil tactique dans le PvP : le pli a été retiré', () => {
    expect(ARENA_SCSS).not.toMatch(/\.tactical-fold/);
  });
});
