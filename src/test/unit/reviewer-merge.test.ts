import { describe, it, expect } from 'vitest';
import { readFileSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

/**
 * Étape « Squash merge » de reviewer.yml, EXÉCUTÉE sous bash avec un faux `gh`
 * (même principe que le filtre de dispatch du tech-lead dans
 * workflow-integrity.test.ts) : on teste le vrai script, pas une copie.
 *
 * Contrat (docs/AGENT_PIPELINE.md § Impact & merge) :
 *   minor + CI verte + pas de changes → squash merge
 *   major sans validation humaine     → pas de merge, label needs-human
 *   major + label human-approved      → squash merge
 *   changements demandés              → pas de merge, dev agent relancé (3 tours max)
 */

const STEP = 'Squash merge (minor auto, major si validation humaine)';

function stepRunScript(workflow: string, stepName: string): string {
  const lines = workflow.split('\n');
  const start = lines.findIndex((l) => l.trim() === `- name: ${stepName}`);
  if (start === -1) throw new Error(`étape « ${stepName} » introuvable`);
  const runAt = lines.findIndex((l, i) => i > start && /^\s*run:\s*\|\s*$/.test(l));
  const indent = lines[runAt].length - lines[runAt].trimStart().length;
  const body: string[] = [];
  for (let i = runAt + 1; i < lines.length; i += 1) {
    const l = lines[i];
    if (l.trim() !== '' && l.length - l.trimStart().length <= indent) break;
    body.push(l);
  }
  const dedent = Math.min(...body.filter((l) => l.trim()).map((l) => l.length - l.trimStart().length));
  return `${body.map((l) => l.slice(dedent)).join('\n')}\n`;
}

type Scenario = {
  impact: 'minor' | 'major';
  state?: string;
  labels?: string;
  verdict?: string;
  changes?: number;
  rounds?: number;
  humanApprovals?: number;
  failing?: number;
  agent?: 'ok' | 'unavailable';
};

function run(sc: Scenario) {
  const dir = mkdtempSync(join(tmpdir(), 'reviewer-merge-'));
  try {
    const script = stepRunScript(readFileSync('.github/workflows/reviewer.yml', 'utf8'), STEP);
    expect(script).not.toContain('${{');
    writeFileSync(join(dir, 'step.sh'), script);
    const log = join(dir, 'gh.log');
    writeFileSync(log, '');
    if (sc.verdict) writeFileSync(join(dir, 'verdict.txt'), `${sc.verdict}\n`);
    // Faux gh : journalise, et répond aux lectures selon le scénario (les
    // filtres --jq sont reconnus par leur contenu).
    writeFileSync(
      join(dir, 'gh'),
      `#!/usr/bin/env bash
printf '%s\\n' "\${*//$'\\n'/ }" >> "$GH_LOG"
ARGS="$*"
case "$ARGS" in
  *"--json state "*) echo "$S_STATE" ;;
  *"--json headRefOid"*) echo "abc123" ;;
  *"--json labels"*) echo "$S_LABELS" ;;
  *"--json statusCheckRollup"*) echo "$S_FAILING" ;;
  *"/reviews"*"APPROVED"*) echo "$S_HUMAN" ;;
  *"/reviews"*"submitted_at"*) echo "$S_CHANGES" ;;
  *"/reviews"*"Bot"*) echo "$S_ROUNDS" ;;
  *"/comments"*) echo 0 ;;
esac
exit 0
`,
    );
    chmodSync(join(dir, 'gh'), 0o755);
    const res = spawnSync('bash', ['-eo', 'pipefail', join(dir, 'step.sh')], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 20_000,
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        GH_LOG: log,
        GITHUB_REPOSITORY: 'stxtxm/bitbrawler',
        PR_NUMBER: '77',
        IMPACT: sc.impact,
        IMPACT_REASONS: sc.impact === 'major' ? 'fichier sensible: package.json' : 'aucune',
        REVIEW_START: '2026-12-02T00:00:00Z',
        REVIEW_AGENT: sc.agent ?? 'ok',
        SQUASH_SUBJECT: 'feat: QA cohort contract (#77)',
        LINKED_ISSUE: '1450',
        REVIEW_VERDICT_FILE: join(dir, 'verdict.txt'),
        S_STATE: sc.state ?? 'OPEN',
        S_LABELS: sc.labels ?? 'auto-generated',
        S_FAILING: String(sc.failing ?? 0),
        S_HUMAN: String(sc.humanApprovals ?? 0),
        S_CHANGES: String(sc.changes ?? 0),
        S_ROUNDS: String(sc.rounds ?? 0),
      },
    });
    const calls = readFileSync(log, 'utf8').split('\n').filter(Boolean);
    return { status: res.status, out: `${res.stdout}${res.stderr}`, calls, merged: calls.some((c) => c.startsWith('pr merge 77 --squash')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('reviewer.yml — étape de squash merge exécutée', () => {
  it('minor + CI verte → squash merge avec sujet propre et corps Closes #issue', () => {
    const r = run({ impact: 'minor' });
    expect(r.status, r.out).toBe(0);
    const merge = r.calls.find((c) => c.startsWith('pr merge 77'))!;
    expect(merge).toContain('--squash --delete-branch --match-head-commit abc123');
    expect(merge).toContain('--subject feat: QA cohort contract (#77)');
    expect(merge).toContain('Closes #1450');
    expect(merge).not.toMatch(/skip ci|CF-Pages-Skip/i);
  });

  it('major sans validation humaine → pas de merge, label needs-human + consigne', () => {
    const r = run({ impact: 'major' });
    expect(r.status, r.out).toBe(0);
    expect(r.merged).toBe(false);
    expect(r.calls).toContain('pr edit 77 --add-label needs-human');
    expect(r.calls.some((c) => c.startsWith('pr comment 77') && c.includes('human-approved'))).toBe(true);
  });

  it('major + label human-approved → merge', () => {
    expect(run({ impact: 'major', labels: 'impact:major,human-approved' }).merged).toBe(true);
  });

  it('major + review APPROVED d’un humain sur le commit de tête → merge', () => {
    expect(run({ impact: 'major', humanApprovals: 1 }).merged).toBe(true);
  });

  it('verdict CHANGES → pas de merge, dev agent relancé sur l’issue liée', () => {
    const r = run({ impact: 'minor', verdict: 'CHANGES', rounds: 1 });
    expect(r.merged).toBe(false);
    expect(r.calls).toContain('workflow run opencode.yml -f issue_number=1450 --repo stxtxm/bitbrawler');
  });

  it('request-changes postée pendant le run (sans fichier verdict) → pas de merge', () => {
    expect(run({ impact: 'minor', changes: 1, rounds: 1 }).merged).toBe(false);
  });

  it('au-delà de 3 tours de correction → main à l’humain, plus de relance', () => {
    const r = run({ impact: 'minor', verdict: 'CHANGES', rounds: 4 });
    expect(r.calls).toContain('pr edit 77 --add-label needs-human');
    expect(r.calls.some((c) => c.startsWith('workflow run opencode.yml'))).toBe(false);
  });

  it('CI redevenue rouge entre-temps → pas de merge', () => {
    expect(run({ impact: 'minor', failing: 1 }).merged).toBe(false);
  });

  it('PR déjà fermée/mergée → ne fait rien', () => {
    const r = run({ impact: 'minor', state: 'MERGED' });
    expect(r.merged).toBe(false);
    expect(r.calls.some((c) => c.startsWith('pr edit') || c.startsWith('pr comment'))).toBe(false);
  });

  it('revue IA indisponible + minor → merge quand même (gates déterministes) et le signale', () => {
    const r = run({ impact: 'minor', agent: 'unavailable' });
    expect(r.merged).toBe(true);
    expect(r.calls.some((c) => c.startsWith('pr comment 77') && c.includes('sans revue IA'))).toBe(true);
  });
});
