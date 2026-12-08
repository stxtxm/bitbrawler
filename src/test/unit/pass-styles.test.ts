import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const STYLE_FILE = 'src/styles/components/_pass.scss';

const REQUIRED_SELECTORS = [
  '.pass-premium-badge',
  '.pass-premium-active',
  '.pass-premium-locked',
  '.pass-premium-track',
  '.pass-premium-card',
  '.pass-mission',
  '.pass-mission-complete',
  '.pass-reward-cosmetic',
  '.pass-reset',
];

function readStyles(): string {
  return readFileSync(STYLE_FILE, 'utf8');
}

function ruleBlock(styles: string, selector: string): string {
  const start = styles.indexOf(selector);
  expect(start).toBeGreaterThanOrEqual(0);
  const block = styles.slice(start);
  return block.slice(0, block.indexOf('}'));
}

describe('pass styles', () => {
  it('couvre toutes les classes premium, mission et reset rendues par PassTrack', () => {
    const styles = readStyles();

    REQUIRED_SELECTORS.forEach(selector => {
      expect(styles).toContain(selector);
    });
  });

  it('distingue visuellement une mission terminée', () => {
    const styles = readStyles();
    const complete = ruleBlock(styles, '.pass-mission-complete');

    expect(complete).toMatch(/border-color:\s*\$accent-green/);
    expect(complete).toMatch(/box-shadow:/);
  });

  it('distingue le badge premium actif du badge verrouillé', () => {
    const styles = readStyles();

    expect(ruleBlock(styles, '.pass-premium-active')).toMatch(/\$accent-gold/);
    expect(ruleBlock(styles, '.pass-premium-locked')).toMatch(/#8b7355|rgba\(/);
  });

  it('met en avant les récompenses cosmétiques du track premium', () => {
    const cosmetic = ruleBlock(readStyles(), '.pass-reward-cosmetic');

    expect(cosmetic).toMatch(/\$accent-purple|#b678ff/);
    expect(cosmetic).toMatch(/border-color:/);
  });

  it('traite la zone de reset comme une action destructive', () => {
    const reset = ruleBlock(readStyles(), '.pass-reset');

    expect(reset).toMatch(/\$accent-red/);
  });
});
