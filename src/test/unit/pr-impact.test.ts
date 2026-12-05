import { describe, it, expect, beforeAll } from 'vitest';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * scripts/pr-impact.mjs décide du merge auto (minor) vs validation humaine
 * (major) dans reviewer.yml — docs/AGENT_PIPELINE.md § « Impact & merge ».
 */
type File = { path: string; additions: number; deletions: number };
type Verdict = { impact: 'minor' | 'major' | 'empty'; reasons: string[]; files: number; lines: number };
type Mod = {
  classifyPrImpact: (i: { files: File[]; labels?: string[] }) => Verdict;
  squashSubject: (title: string, pr: number | string) => string;
  MAX_FILES: number;
  MAX_LINES: number;
};

let mod: Mod;
beforeAll(async () => {
  mod = (await import(pathToFileURL(resolve(process.cwd(), 'scripts/pr-impact.mjs')).href)) as Mod;
});

const f = (path: string, lines = 10): File => ({ path, additions: lines, deletions: 0 });

describe('classifyPrImpact', () => {
  it('petite PR de balance/contenu = minor (merge auto)', () => {
    const v = mod.classifyPrImpact({
      files: [f('src/config/gameRules.ts'), f('src/data/monsterAssets.ts', 200), f('src/data/itemAssets.ts', 150)],
    });
    expect(v.impact).toBe('minor');
    expect(v.reasons).toEqual([]);
  });

  it('PR vide = empty (pas de merge auto)', () => {
    expect(mod.classifyPrImpact({ files: [] })).toEqual({
      impact: 'empty',
      reasons: ['PR sans aucun fichier modifié'],
      files: 0,
      lines: 0,
    });
  });

  it('absence de diff prime sur le label impact:major', () => {
    expect(mod.classifyPrImpact({ files: [], labels: ['impact:major'] }).impact).toBe('empty');
  });

  it.each([
    '.github/workflows/ci.yml',
    'supabase/schema.sql',
    'scripts/migrations/001.ts',
    'api/runIdleProcessor.ts',
    'functions/api/idle-processor.ts',
    'wrangler.toml',
    'package.json',
    'package-lock.json',
    'public/sw.js',
  ])('fichier sensible %s = major', (path) => {
    const v = mod.classifyPrImpact({ files: [f(path, 1)] });
    expect(v.impact).toBe('major');
    expect(v.reasons[0]).toContain(path);
  });

  it('trop de fichiers ou de lignes = major', () => {
    const many = Array.from({ length: mod.MAX_FILES + 1 }, (_, i) => f(`src/x${i}.ts`, 1));
    expect(mod.classifyPrImpact({ files: many }).impact).toBe('major');
    expect(mod.classifyPrImpact({ files: [f('src/big.ts', mod.MAX_LINES + 1)] }).impact).toBe('major');
  });

  it('les tests, la donnée QA et la mémoire agents ne comptent pas dans la taille', () => {
    const v = mod.classifyPrImpact({
      files: [
        f('src/utils/x.ts', 50),
        f('src/test/unit/x.test.ts', 5000),
        f('qa/stats.json', 9000),
        f('.opencode/memory/dev.json', 300),
      ],
    });
    expect(v).toMatchObject({ impact: 'minor', files: 1, lines: 50 });
  });

  it('un label impact:major / needs-human force la validation humaine', () => {
    expect(mod.classifyPrImpact({ files: [f('src/a.ts')], labels: ['needs-human'] }).impact).toBe('major');
    expect(mod.classifyPrImpact({ files: [f('src/a.ts')], labels: ['Impact:Major'] }).impact).toBe('major');
    expect(mod.classifyPrImpact({ files: [f('src/a.ts')], labels: ['auto-generated'] }).impact).toBe('minor');
  });
});

describe('squashSubject', () => {
  it('garde un titre conventionnel et suffixe le numéro de PR', () => {
    expect(mod.squashSubject('fix(qa): cap fleet reset', 12)).toBe('fix(qa): cap fleet reset (#12)');
  });

  it('transforme « Proposition: … » en feat: conventionnel', () => {
    expect(mod.squashSubject('Proposition: QA Cohort Contract', 1452)).toBe('feat: QA Cohort Contract (#1452)');
  });

  it('retire tout marqueur de skip (sinon Cloudflare saute le déploiement prod)', () => {
    const s = mod.squashSubject('chore: tweak [skip ci] [CF-Pages-Skip]', 3);
    expect(s).not.toMatch(/skip/i);
    expect(s).toBe('chore: tweak (#3)');
  });

  it('borne la longueur du sujet', () => {
    const s = mod.squashSubject(`feat: ${'x'.repeat(300)}`, 9);
    expect(s.length).toBeLessThanOrEqual(110);
    expect(s.endsWith('(#9)')).toBe(true);
  });
});
