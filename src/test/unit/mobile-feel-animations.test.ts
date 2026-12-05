import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

/**
 * Garde-fous du « feeling mobile » : transitions de pages, modales
 * bottom-sheet, onglets d'inventaire et repli prefers-reduced-motion.
 *
 * jsdom ne résout pas les feuilles de style (getComputedStyle ne voit ni les
 * keyframes ni les transitions), on applique donc le pattern établi par
 * sprite-animations.test.ts : assertions sur la source SCSS.
 */

const ANIMATIONS = 'src/styles/base/_animations.scss';
const LAYOUT = 'src/styles/base/_layout.scss';
const CONTAINERS = 'src/styles/components/_containers.scss';
const INVENTORY = 'src/styles/pages/_arena-inventory.scss';
const VARIABLES = 'src/styles/_variables.scss';
const BUTTONS = 'src/styles/components/_buttons.scss';
const ARENA = 'src/styles/pages/_arena.scss';
const HOME = 'src/styles/pages/_home.scss';
const RANKINGS = 'src/styles/pages/_rankings.scss';

function read(file: string): string {
  return readFileSync(file, 'utf8');
}

/** Extrait le bloc `sélecteur { ... }` le plus externe trouvé pour `needle`. */
function blockContaining(source: string, needle: string): string | null {
  const start = source.indexOf(needle);
  if (start < 0) return null;
  const open = source.indexOf('{', start);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

/** Bloc SCSS équilibré démarrant par une déclaration de sélecteur exacte. */
function scssBlock(source: string, selector: string): string | null {
  const start = source.indexOf(`${selector} {`);
  if (start < 0) return null;
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

/** Bloc équilibré d'une règle écrite en colonne 0 (niveau racine SCSS). */
function topLevelBlock(source: string, selector: string): string | null {
  const start = source.search(new RegExp(`^${selector.replace(/[.{}]/g, '\\$&')} \\{`, 'm'));
  if (start < 0) return null;
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}

/** Durée SCSS → millisecondes. Accepte les littéraux `0.2s`/`200ms` et les
 * tokens `$dur-*` définis dans `_variables.scss`. */
function durationMs(token: string): number {
  if (token.startsWith('$')) {
    const vars = read(VARIABLES);
    const raw = vars.match(new RegExp(`${token.replace('$', '\\$')}:\\s*([\\d.]+)(ms|s)`, ''))?.slice(1);
    if (!raw) return Number.NaN;
    const value = Number(raw[0]);
    return raw[1] === 's' ? value * 1000 : value;
  }
  const value = Number.parseFloat(token);
  return token.endsWith('ms') ? value : value * 1000;
}

/** Extrait `animation: <name> <durée> <ease>` d'un bloc en ms. */
function animationDurationMs(block: string, name: string): number {
  const match = block.match(new RegExp(`animation:\\s*${name}\\s+(\\$[\\w-]+|[\\d.]+m?s)`));
  return match ? durationMs(match[1]) : Number.NaN;
}

describe('feeling mobile — animations et transitions', () => {
  it('définit les keyframes partagées pageEnter et modalSlideUp', () => {
    const source = read(ANIMATIONS);
    for (const name of ['pageEnter', 'modalSlideUp']) {
      expect(blockContaining(source, `@keyframes ${name}`)).not.toBeNull();
    }
  });

  it('anime l\'entrée des pages routées via .App > .container', () => {
    const layout = read(LAYOUT);
    expect(layout).toMatch(/\.App > \.container\s*\{[^}]*animation:\s*pageEnter/);
    // Une transition de page doit rester sous 400ms : au-delà, la navigation
    // paraît lente sur mobile.
    const duration = layout.match(/animation:\s*pageEnter\s+(\$[\w-]+|[\d.]+m?s)/)?.[1];
    expect(durationMs(duration ?? '')).toBeLessThanOrEqual(400);
  });

  it('fait monter les modales en bottom-sheet sur mobile', () => {
    const containers = read(CONTAINERS);
    const mobileBlock = containers.match(/@include mobile\s*\{([^{}]*)\}/)?.[0] ?? '';
    expect(mobileBlock).toContain('modalSlideUp');
    // La montée est encore plus courte que la page : une modale doit
    // répondre instantanément au doigt.
    expect(mobileBlock).toMatch(/modalSlideUp\s+(\$[\w-]+|[\d.]+m?s)/);
    const upDuration = mobileBlock.match(/modalSlideUp\s+(\$[\w-]+|[\d.]+m?s)/)?.[1];
    expect(durationMs(upDuration ?? '')).toBeLessThanOrEqual(400);
  });

  it('garde un fade d\'overlay rapide (0.2s max)', () => {
    const overlay = blockContaining(read(CONTAINERS), '.retro-modal-overlay');
    expect(overlay).not.toBeNull();
    expect(animationDurationMs(overlay!, 'fadeIn')).toBeLessThanOrEqual(200);
  });

  it('anime le contenu des onglets inventaire/shop/fusion au switch', () => {
    const source = read(INVENTORY);
    // Règle groupée : les trois racines de contenu d'onglet fondent au montage.
    const grouped = source.match(
      /\.inventory-body,\s*\.inventory-shop-tab,\s*\.inventory-fusion-tab\s*\{[^}]*animation:\s*fadeIn/,
    );
    expect(grouped, 'règle groupée fadeIn manquante pour les onglets').not.toBeNull();
  });

  it('donne un retour tactile d\'enfoncement aux onglets d\'inventaire', () => {
    const source = read(INVENTORY);
    const tabBlock = scssBlock(source, '.inventory-tab');
    expect(tabBlock, 'bloc .inventory-tab introuvable').not.toBeNull();
    // L'onglet a un état :active (feedback au doigt) et une transition
    // incluant border-color (changement d'état actif fluide).
    expect(tabBlock).toContain(':active');
    expect(tabBlock).toMatch(/transition:[^;]*border-color/);
  });

  it('désactive les nouvelles animations sous prefers-reduced-motion', () => {
    const source = read(ANIMATIONS);
    const reducedBlock = blockContaining(source, '@media (prefers-reduced-motion: reduce)');
    expect(reducedBlock).not.toBeNull();
    expect(reducedBlock).toContain('.App > .container');
    expect(reducedBlock).toContain('.retro-modal');
    expect(reducedBlock).toContain('.scene-swap');
    expect(reducedBlock).toContain('.ranking-row');
  });

  it('réserve les hovers aux pointeurs fins (pas de sticky-hover au doigt)', () => {
    // Le mixin doit exister et être utilisé sur tous les éléments
    // interactifs à effet hover : boutons, icones d'entête, onglets, nav.
    expect(read(VARIABLES)).toMatch(
      /@mixin hoverable\s*\{[^@]*@media \(hover: hover\) and \(pointer: fine\)/,
    );
    for (const [file, name] of [
      [BUTTONS, '.button'],
      [ARENA, '.icon-btn'],
      [INVENTORY, '.inventory-tab'],
      [HOME, '.nav-btn'],
    ] as const) {
      expect(read(file).includes('@include hoverable'), `${name} : hover non gate`).toBe(true);
    }
  });

  it('fonde la scène au swap PvE ⇄ PvP via un wrapper .scene-swap', () => {
    expect(read(ARENA)).toMatch(/\.scene-swap\s*\{[^}]*animation:\s*sceneSwap/);
    // Le wrapper est positionné pour remplir .scene-box sans casser le
    // layout filaire (fils en width/height 100%).
    const block = blockContaining(read(ARENA), '.scene-swap');
    expect(block).toContain('position: absolute');
    expect(block).toContain('inset: 0');
  });

  it('fait entrer les lignes de classement en cascade', () => {
    const rankings = read(RANKINGS);
    expect(rankings).toMatch(/\.ranking-row\s*\{[^}]*animation:\s*rowEnter/);
    // Décalage rang par rang jusqu'au top 12, puis arrivée groupée.
    expect(rankings).toContain('@for $i from 1 through 12');
    expect(rankings).toContain('nth-child(n + 13)');
  });

  it('contient le scroll des modales (plus de rebond en chaîne)', () => {
    const containers = read(CONTAINERS);
    // Bloc racine .retro-modal uniquement (le &.closing contient un
    // .retro-modal imbriqué indenté, écarté par topLevelBlock).
    const rootModal = topLevelBlock(containers, '.retro-modal');
    expect(rootModal).not.toBeNull();
    expect(rootModal).toContain('overscroll-behavior: contain');
    expect(rootModal).toContain('modalSlideIn');
  });

  it('définit les animations de sortie de modale sur la classe .closing', () => {
    const containers = read(CONTAINERS);
    const closingBlock = blockContaining(containers, '&.closing');
    expect(closingBlock, 'bloc .closing manquant sur .retro-modal-overlay').not.toBeNull();
    expect(closingBlock).toContain('animation: fadeOut');
    expect(closingBlock).toContain('animation: modalSlideDown');
    // Les taps traversants pendant la fermeture sont neutralisés.
    expect(closingBlock).toContain('pointer-events: none');
  });

  it('expose fadeOut et modalSlideUp en keyframes partagées', () => {
    const source = read(ANIMATIONS);
    for (const name of ['fadeOut', 'modalSlideDown']) {
      expect(blockContaining(source, `@keyframes ${name}`)).not.toBeNull();
    }
  });

  it('charge la feuille de style des succès avant base/mobile-shell', () => {
    const main = read('src/styles/main.scss');
    const achIdx = main.indexOf("@use 'pages/achievements'");
    const shellIdx = main.indexOf("@use 'base/mobile-shell'");
    expect(achIdx).toBeGreaterThan(-1);
    expect(achIdx).toBeLessThan(shellIdx);
  });

  it('évite tout flash noir sur .scene-swap et synchronise le dessin canvas via useLayoutEffect', () => {
    const anim = read(ANIMATIONS);
    const swapBlock = blockContaining(anim, '@keyframes sceneSwap');
    expect(swapBlock).not.toBeNull();
    expect(swapBlock).not.toMatch(/opacity:\s*0\s*;/);

    const gridCanvas = read('src/components/sprite/PixelGridCanvas.tsx');
    expect(gridCanvas).toMatch(/useLayoutEffect\(\(\)\s*=>\s*\{\s*const canvas = ref\.current/);
  });

  it('supprime les glyphes Unicode cassés dans le shop et fusion', () => {
    const forge = read('src/styles/components/_forge.scss');
    const shopPanel = read('src/components/forge/ShopPanel.tsx');
    expect(forge).not.toContain('⛓');
    expect(shopPanel).not.toContain('🜁');
    expect(read(INVENTORY)).toContain('.inventory-fusion-tab');
  });
});
