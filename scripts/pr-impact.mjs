#!/usr/bin/env node
// Classification DÉTERMINISTE de l'impact d'une PR (docs/AGENT_PIPELINE.md §
// « Impact & merge »). Remplace le jugement du LLM reviewer, qui décidait seul
// du merge — avec des modèles gratuits, ce verdict était aléatoire.
//
//   minor → le reviewer.yml squash-merge dès que CI + revue sont OK
//   major → revue IA quand même, puis label `needs-human` : un humain ajoute
//           `human-approved` (ou approuve la PR) et le reviewer merge.
//
// Usage CLI (dans reviewer.yml) : node scripts/pr-impact.mjs <pr_number>
//   → imprime le JSON du verdict et écrit impact=/reasons=/subject= dans
//     $GITHUB_OUTPUT si défini.

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Fichiers dont la moindre modification exige un humain : CI/CD, prod
// serveur, base de données, dépendances, service worker.
export const MAJOR_PATHS = [
  /^\.github\/workflows\//,
  /^supabase\//,
  /(^|\/)migrations?\//,
  /\.sql$/,
  /^api\//,
  /^functions\//,
  /^wrangler\.toml$/,
  /^package(-lock)?\.json$/,
  /^public\/sw\.js$/,
];

// Les tests et données QA gonflent les diffs sans risque : hors budget taille.
const IGNORED_FOR_SIZE = [/^src\/test\//, /\.test\.tsx?$/, /^qa\/.*\.json$/, /^\.opencode\/memory\//];

export const MAX_FILES = 15;
export const MAX_LINES = 800;

// Labels (sur la PR ou l'issue liée) qui forcent la décision.
export const FORCE_MAJOR_LABELS = ['impact:major', 'needs-human', 'force-major'];

/**
 * @param {{ files: { path: string, additions: number, deletions: number }[], labels?: string[] }} input
 * @returns {{ impact: 'minor' | 'major' | 'empty', reasons: string[], files: number, lines: number }}
 */
export function classifyPrImpact({ files, labels = [] }) {
  if (!Array.isArray(files) || files.length === 0) {
    return { impact: 'empty', reasons: ['PR sans aucun fichier modifié'], files: 0, lines: 0 };
  }
  const reasons = [];
  for (const f of files) {
    if (MAJOR_PATHS.some((re) => re.test(f.path))) reasons.push(`fichier sensible: ${f.path}`);
  }
  const counted = files.filter((f) => !IGNORED_FOR_SIZE.some((re) => re.test(f.path)));
  const lines = counted.reduce((n, f) => n + (f.additions || 0) + (f.deletions || 0), 0);
  if (counted.length > MAX_FILES) reasons.push(`${counted.length} fichiers (> ${MAX_FILES})`);
  if (lines > MAX_LINES) reasons.push(`${lines} lignes (> ${MAX_LINES})`);
  for (const l of labels) {
    if (FORCE_MAJOR_LABELS.includes(l.toLowerCase())) reasons.push(`label ${l}`);
  }
  return { impact: reasons.length > 0 ? 'major' : 'minor', reasons, files: counted.length, lines };
}

const CONVENTIONAL = /^(feat|fix|chore|refactor|docs|test|perf|style|ci|build|revert)(\([^)]+\))?!?:\s/i;

/**
 * Sujet du commit squash sur master : conventionnel, sans marqueur de skip
 * (un `[skip ci]` / `[CF-Pages-Skip]` dans le message ferait sauter le
 * déploiement Cloudflare de PRODUCTION), suffixé du numéro de PR.
 */
export function squashSubject(title, prNumber) {
  let t = String(title || '').replace(/\[(skip ci|ci skip|cf-pages-skip|no ci)\]/gi, '').replace(/\s+/g, ' ').trim();
  if (!CONVENTIONAL.test(t)) {
    const isFix = /^(fix|bug|hotfix)\b/i.test(t);
    t = t.replace(/^(proposition( majeure)?|feature|feat|fix|bug|hotfix)\s*[:\-—]\s*/i, '');
    t = `${isFix ? 'fix' : 'feat'}: ${t || `PR #${prNumber}`}`;
  }
  if (t.length > 100) t = `${t.slice(0, 97).trimEnd()}…`;
  return `${t} (#${prNumber})`;
}

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
}

function main(prNumber) {
  const pr = JSON.parse(gh(['pr', 'view', prNumber, '--json', 'files,labels,title,body']));
  const labels = pr.labels.map((l) => l.name);
  const issue = (pr.body || '').match(/(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/i)?.[1];
  if (issue) {
    try {
      labels.push(...JSON.parse(gh(['issue', 'view', issue, '--json', 'labels'])).labels.map((l) => l.name));
    } catch {
      // Issue illisible : on classe sur la PR seule (les fichiers suffisent).
    }
  }
  const verdict = classifyPrImpact({ files: pr.files, labels });
  const subject = squashSubject(pr.title, prNumber);
  console.log(JSON.stringify({ ...verdict, subject, issue: issue ?? null }, null, 2));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `impact=${verdict.impact}\nreasons=${verdict.reasons.join('; ') || 'aucune'}\nsubject=${subject}\nissue=${issue ?? ''}\n`,
    );
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const pr = process.argv[2];
  if (!/^\d+$/.test(pr ?? '')) {
    console.error('usage: node scripts/pr-impact.mjs <pr_number>');
    process.exit(2);
  }
  main(pr);
}
