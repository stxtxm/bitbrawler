import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PARTIAL = 'src/styles/components/_combat-coach.scss';
const REGISTRY = 'src/styles/components/_combat.scss';

const REQUIRED_SELECTORS = [
  '.combat-coach-card',
  '.combat-coach-header',
  '.combat-coach-icon',
  '.combat-coach-title',
  '.combat-coach-optional',
  '.combat-coach-body',
  '.combat-coach-kind',
  '.combat-coach-advice-title',
  '.combat-coach-detail',
  '.combat-coach-actions',
  '.combat-coach-apply',
  '.combat-coach-no-penalty',
];

describe('combat coach styles', () => {
  it('est enregistré par l index des styles de combat', () => {
    expect(readFileSync(REGISTRY, 'utf8')).toContain("@forward 'combat-coach';");
  });

  it('fournit un partiel avec toutes les classes de la carte', () => {
    const styles = readFileSync(PARTIAL, 'utf8');

    REQUIRED_SELECTORS.forEach((selector) => {
      expect(styles).toContain(selector);
    });
  });

  it('ne touche pas au padding, à la marge ou à la bordure de la coque', () => {
    const styles = readFileSync(PARTIAL, 'utf8');

    expect(styles).not.toMatch(/^\s*\.App\s*\{/m);
    expect(styles).not.toMatch(/^\s*\.container\s*\{/m);
  });
});
