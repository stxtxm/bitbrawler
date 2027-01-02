/**
 * Workflow Integrity Tests
 *
 * Source-assertion guards on the CI/CD automation contracts:
 * - opencode.yml must always re-dispatch CI explicitly when a bot PR head
 *   commit is a skip-ci marker ([skip ci]) — otherwise GitHub suppresses the
 *   pull_request CI trigger and the CI → reviewer chain never fires.
 * - reviewer.yml must never merge a PR that carries no CI checks without
 *   running the full validation gate (lint, tsc, tests, build) itself.
 *
 * These tests read the workflow files from disk (same pattern as
 * qa-analysis.test.ts) so a regression in the merge reliability fix is caught.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, chmodSync, rmSync } from 'fs'
import { join, resolve, relative } from 'path'
import { tmpdir } from 'os'
import { spawnSync } from 'child_process'
import qaBotConfig from '../../../qa/qa-bot.config.js'

const readWorkflow = (name: string): string =>
  readFileSync(join(process.cwd(), '.github', 'workflows', name), 'utf8')

describe('Workflow contracts: auto bot-merge reliability ([skip ci] head)', () => {
  const opencode = readWorkflow('opencode.yml')
  const reviewer = readWorkflow('reviewer.yml')
  const ci = readWorkflow('ci.yml')

  it('opencode.yml dispatches CI explicitly on every bot PR', () => {
    // GitHub retient le run pull_request des PRs ouvertes avec GITHUB_TOKEN
    // (`action_required`, zéro job) : la PR n'a alors aucun check, ci.yml ne
    // dispatche jamais le reviewer et la PR reste muette. Le dispatch ne doit
    // donc plus être conditionné à un commit de tête [skip ci] (HEAD_MSG).
    expect(opencode).toContain('gh workflow run ci.yml')
    expect(opencode).toContain('--ref "$BRANCH"')
    expect(opencode).toContain('-f pr_number="$PR_NUMBER"')
    expect(opencode).not.toContain('HEAD_MSG')
  })

  it('opencode.yml never auto-merges — merge is manual after reviewer approval', () => {
    expect(opencode).not.toMatch(/gh pr merge --auto/)
    expect(opencode).not.toMatch(/gh pr merge "\$PR_NUMBER" --squash/)
    expect(opencode).toContain('gh pr merge --disable-auto')
    expect(opencode).not.toContain('--merge --admin')
    expect(opencode).toContain('mode != \'supervisor\'')
  })

  it('reviewer.yml merges low-impact PRs automatically and defers big-impact ones', () => {
    // Depuis 2026-12 le merge est DÉTERMINISTE (shell), plus confié au LLM :
    // impact calculé par scripts/pr-impact.mjs (version de master), merge
    // squash si minor ou si validation humaine (label human-approved).
    const reviewer = readWorkflow('reviewer.yml')
    expect(reviewer).toContain('git show origin/master:scripts/pr-impact.mjs')
    expect(reviewer).toContain('NE MERGE JAMAIS TOI-MÊME')
    expect(reviewer).toContain('gh pr merge "$PR_NUMBER" --squash --delete-branch')
    expect(reviewer).toContain('--match-head-commit "$HEAD_SHA" --subject "$SQUASH_SUBJECT"')
    expect(reviewer).toMatch(/if \[ "\$IMPACT" = "major" \] && \[ "\$HUMAN_OK" != "yes" \]/)
    expect(reviewer).toContain('human-approved')
  })

  it('reviewer.yml blocks empty PRs before merge and keeps the linked issue open', () => {
    expect(reviewer).toContain('if [ "$IMPACT" = "empty" ]; then')
    expect(reviewer).toContain('PR vide (0 fichier)')
    expect(reviewer).toContain('--add-label "needs-rework"')
    expect(reviewer).toContain('--remove-label "auto-generated"')
    expect(reviewer).toContain('EMPTY_PR=true')
    const mergeStep = reviewer.split('- name: Squash merge (minor auto, major si validation humaine)')[1] ?? ''
    expect(mergeStep).toContain("env.EMPTY_PR != 'true'")
    expect(reviewer).toContain("if: env.EMPTY_PR != 'true' && env.DEPS_BLOCKED != 'true' && env.CI_GATE_BLOCKED != 'true'")
  })

  it('opencode.yml falls back to the source issue title when the generated PR title is invalid', () => {
    expect(opencode).toContain('PR_TITLE')
    expect(opencode).toContain('Migration: add col')
    expect(opencode).toContain("gh issue view \"$ISSUE_NUMBER\" --json title --jq '.title'")
    expect(opencode).toContain('--title "$PR_TITLE"')
  })

  it('no workflow declares the invalid `workflows` permission', () => {
    const files = readdirSync(join(process.cwd(), '.github', 'workflows')).filter(f => f.endsWith('.yml'))
    for (const file of files) {
      expect(readWorkflow(file), file).not.toMatch(/^\s*workflows:\s*write\s*$/m)
    }
  })

  it('ci.yml exposes the pr_number workflow_dispatch input', () => {
    expect(ci).toMatch(/workflow_dispatch:\s*\n\s*inputs:/)
    expect(ci).toContain('pr_number')
  })

  it('ci.yml validates the PR head on dispatch, not the default branch', () => {
    // Un dispatch manuel sans `--ref` s'exécutait sur master : le job affichait
    // « success » pour du code qu'il n'avait jamais compilé, puis transmettait
    // ci_green=true au reviewer (#1179, run 39067317103).
    expect(ci).toContain("format('refs/pull/{0}/head', github.event.inputs.pr_number)")
    expect(ci).toContain("github.event_name == 'workflow_dispatch'")
    // Hors dispatch, ref doit rester vide pour laisser checkout choisir le
    // commit de merge de la PR.
    expect(ci).toMatch(/ref:.*\|\| ''/)
  })

  it('ci.yml still dispatches the reviewer on CI pass', () => {
    expect(ci).toContain('gh workflow run')
    expect(ci).toMatch(/reviewer/i)
  })

  it('reviewer.yml runs the full validation gate when the PR has no CI checks', () => {
    expect(reviewer).toContain('statusCheckRollup')
    expect(reviewer).toContain('CHECK_COUNT')
    expect(reviewer).toContain('npm run lint')
    expect(reviewer).toContain('npx tsc --noEmit')
    expect(reviewer).toContain('npm test')
    expect(reviewer).toContain('npm run build')
    expect(reviewer).toContain('request-changes')
  })

  it('reviewer CI gates ignore their own preflight status when runs cancel each other', () => {
    expect(reviewer.match(/\.name \/\/ ""\) != "preflight"/g)).toHaveLength(2)
  })
})

describe('Workflow contract: concurrent patch-note deployments', () => {
  const patchNotes = readWorkflow('patch-notes.yml')

  it('keeps the merged PR context available when creating the patch-note commit', () => {
    expect(patchNotes).toContain('PR_NUMBER: ${{ github.event.pull_request.number }}')
    expect(patchNotes).toContain('PR_TITLE: ${{ github.event.pull_request.title }}')
    expect(patchNotes).toContain('docs(patch-notes): PR #$PR_NUMBER')
  })

  it('reapplies the idempotent patch-note update on current master after a push race', () => {
    expect(patchNotes).toContain('for attempt in {1..10}')
    expect(patchNotes).toContain('git push origin HEAD:master')
    expect(patchNotes).toContain('git fetch origin master')
    expect(patchNotes).toContain('git switch --detach origin/master')
    expect(patchNotes).toContain('npx tsx scripts/update-patch-notes.ts')
    expect(patchNotes).not.toContain('git pull --rebase origin master || true')
  })
})

describe('Workflow files declare unique job names', () => {
  // Regression: inserting the `preflight` job ahead of `review` left the
  // `review:` key declared twice at the job level. Every local check passed —
  // PyYAML silently keeps the last duplicate — but GitHub rejects the file
  // with "'review' is already defined" and the entire reviewer dispatch dies
  // on HTTP 422. The CI step then reported a bare "exit code 1", which points
  // at the job that failed rather than at the malformed workflow behind it.
  //
  // Parsed line-by-line on purpose: a real YAML parser would need types for
  // js-yaml, and job-level keys are exactly what GitHub complains about.
  const jobNames = (source: string): string[] => {
    const lines = source.split('\n')
    const start = lines.findIndex(l => /^jobs:\s*$/.test(l))
    if (start === -1) return []
    const names: string[] = []
    for (const line of lines.slice(start + 1)) {
      // A top-level key ends the `jobs:` block.
      if (/^[^\s#]/.test(line) && line.trim() !== '') break
      const m = /^  ([A-Za-z0-9_-]+):\s*$/.exec(line)
      if (m) names.push(m[1])
    }
    return names
  }

  const workflowDir = join(process.cwd(), '.github', 'workflows')
  const workflowFiles = readdirSync(workflowDir).filter(f => f.endsWith('.yml'))

  it('finds job names in a known-good workflow', () => {
    // Guards the parser itself: if this returns nothing, the duplicate check
    // below would pass vacuously for every file.
    expect(jobNames(readWorkflow('reviewer.yml'))).toContain('review')
  })

  it.each(workflowFiles)('%s has no duplicated job key', file => {
    const names = jobNames(readWorkflow(file))
    const duplicates = names.filter((n, i) => names.indexOf(n) !== i)
    expect(duplicates).toEqual([])
  })
})

describe('Memory save must never block the PR push', () => {
  // Incident 2026-10-17 (issue #1132, run 39058690947): the dev agent implemented
  // the fix and validation passed, then "Save agent session memory" died on
  // `jq --argjson` because the agent had written invalid JSON. GitHub runs `run:`
  // steps with `bash -e`, so jq's exit 2 killed the step — and "Push and manage
  // PR" is guarded by success(), so the whole implementation was silently
  // dropped. A perfectly good run produced nothing.
  //
  // The step also used to read `CURRENT` from master's `.opencode/memory/dev.json`
  // before switching to the `memory` branch. Master only keeps a vestige that
  // agents never read (the loader prefers refs/remotes/origin/memory), so every
  // successful save overwrote the accumulated notes and known_limitations.
  //
  // Both invariants are asserted here so neither can regress quietly.
  const source = readWorkflow('opencode.yml')
  const start = source.indexOf('- name: Save agent session memory')
  expect(start, 'step "Save agent session memory" is missing from opencode.yml').toBeGreaterThan(-1)
  const nextStep = source.indexOf('\n      - name:', start + 1)
  const step = source.slice(start, nextStep === -1 ? undefined : nextStep)

  it('tolerates its own failure so the PR push still runs', () => {
    expect(step).toContain('continue-on-error: true')
  })

  it('validates the agent notes before handing them to --argjson', () => {
    // The agent writes /tmp/agent-session-notes.json by hand: trailing commas,
    // raw newlines and markdown fences are all normal.
    expect(step).toContain('jq -e . /tmp/agent-session-notes.json')
    expect(step).toContain('--rawfile')
  })

  it('reads the accumulated memory from the memory branch, not from master', () => {
    const readsCurrent = step.indexOf('CURRENT=$(cat .opencode/memory/dev.json')
    const switchesBranch = step.indexOf('git checkout memory')
    expect(readsCurrent).toBeGreaterThan(-1)
    expect(switchesBranch).toBeGreaterThan(-1)
    expect(readsCurrent).toBeGreaterThan(switchesBranch)
  })
})

describe('Reviewer preflight must be able to see the PR', () => {
  // Incident 2026-10-17 (PR #1176): the preflight job has no actions/checkout —
  // it only reads the PR state — so there is no git repository in the workspace
  // and `gh` cannot infer which repo it is talking to. It exits with
  // « failed to run git: fatal: ... n'est pas un dépôt git ».
  //
  // The script swallowed that with `2>/dev/null || echo ""`, turned it into
  // "unknown", and skipped the review. Every reviewer run was therefore green
  // and did nothing: reviews were off across the board, invisibly. That is worse
  // than a red run — nothing to look at, nothing to fix.
  //
  // Two invariants: gh is told which repo to use, and an unreadable state is a
  // loud failure rather than a silent skip.
  const source = readWorkflow('reviewer.yml')
  const start = source.indexOf('- name: Skip review if the PR is not open')
  expect(start, 'preflight gate step is missing from reviewer.yml').toBeGreaterThan(-1)
  const end = source.indexOf('\n  review:', start)
  const gate = source.slice(start, end === -1 ? undefined : end)

  it('tells gh which repository to use, since the job has no checkout', () => {
    expect(source.slice(source.indexOf('  preflight:'), source.indexOf('\n  review:'))).toContain(
      'GH_REPO: ${{ github.repository }}'
    )
  })

  it('fails loudly instead of silently skipping when the state is unreadable', () => {
    // A blind preflight must not be able to disable the whole reviewer quietly:
    // it retries, then exits non-zero so the run is red and visible.
    expect(gate).toContain('exit 1')
    expect(gate).toMatch(/for attempt in/)
    // The exact anti-pattern that caused the outage: reading the state with
    // stderr discarded and defaulting the result to "", which became "unknown".
    expect(gate).not.toMatch(/gh pr view[^\n]*2>\/dev\/null/)
  })

  it('still skips a genuinely closed or merged PR', () => {
    // The ghost-run fix must survive: a merged PR is not worth reviewing.
    expect(gate).toContain('should_review=false')
    expect(gate).toContain('should_review=true')
  })
})

describe('QA stats commits survive a concurrent master (#1132)', () => {
  // Three QA runs a day plus manual dispatches all write qa/stats.json on master,
  // and master also moves for other reasons (the reviewer merges PRs, other bots
  // commit). qa/stats.json is rewritten whole on every run, so any concurrent
  // write is a rebase conflict — the old bare `git pull --rebase` left the step
  // red and the run's stats were lost.
  //
  // Proven on a real git sandbox with two runs writing different stats:
  //   old step -> exit 1, master keeps A, B's stats gone
  //   new step -> exit 0, master holds B, the fresh stats
  const source = readWorkflow('qa-tester.yml')
  const step = source.slice(source.indexOf('- name: Commit QA stats'))

  it('serialises QA runs instead of racing them', () => {
    expect(source).toMatch(/^concurrency:/m)
    expect(source).toMatch(/^\s{2}group: qa-stats-commit$/m)
    // A QA run must never be cancelled mid-flight: it just played a real fight.
    // Line-anchored so a comment mentioning the setting cannot satisfy the guard.
    expect(source).toMatch(/^\s{2}cancel-in-progress: false$/m)
  })

  it('retries the rebase and keeps the fresh stats on conflict', () => {
    expect(step).toMatch(/for tentative in/)
    expect(step).toContain('git rebase --abort')
    // During a rebase, `theirs` is the commit being replayed: our fresh stats.
    expect(step).toMatch(/git -c rebase\.autoStash=true pull --rebase -X theirs/)
  })

  it('fails loudly instead of losing stats silently', () => {
    expect(step).toContain('::error::')
    expect(step).toContain('exit 1')
  })

  it('pins the runner image instead of following ubuntu-latest', () => {
    // 2026-10-22 : `ubuntu-latest` a basculé sur Ubuntu 26.04, que
    // playwright@1.60 ne connaît pas encore :
    //   ERROR: Playwright does not support chromium on ubuntu26.04-x64
    // Le job mourait à l'installation du navigateur, avant le premier combat,
    // neuf runs d'affilée. Une image épinglée garde la QA debout quand
    // `latest` roule : c'est au navigateur de suivre l'OS, pas l'inverse.
    expect(source).toMatch(/^\s{4}runs-on: ubuntu-24\.04$/m)
    expect(source).not.toMatch(/^\s{4}runs-on: ubuntu-latest$/m)
    // La version est loguée : l'erreur ne nomme que l'OS, jamais le paquet.
    expect(source).toMatch(/npx playwright --version/)
  })
})

describe('Agent workflows send no OpenCode credential', () => {
  // Incident 2026-10-17: the repo secret OPENCODE_API_KEY had expired (last
  // rotated 2026-05-24). Every agent step exported it, so the provider answered
  // "This API key has expired" and the whole model chain died in ~3s per model.
  // The dev-agent implemented nothing and no PR could be reviewed — the runs
  // looked like instant model failures, not like an expired secret.
  //
  // The `opencode/*-free` models need no credential at all. Verified locally:
  // `opencode auth list` lists no `opencode` provider, and an unauthenticated
  // run against the public endpoint succeeds. Exporting an expired key is
  // therefore strictly worse than exporting nothing.
  //
  // If a paid model is ever wired in, it needs a key scoped to that step only —
  // pair it with a rotation reminder and update this test deliberately.
  const workflowDir = join(process.cwd(), '.github', 'workflows')
  const workflowFiles = readdirSync(workflowDir).filter(f => f.endsWith('.yml'))

  it.each(workflowFiles)('%s does not export OPENCODE_API_KEY', file => {
    expect(readWorkflow(file)).not.toContain('OPENCODE_API_KEY')
  })

  it('agent models are configurable via repository variables (with safe defaults)', () => {
    const opencode = readWorkflow('opencode.yml')
    for (const variable of ['AGENT_MODEL_PRIMARY', 'AGENT_MODEL_SECONDARY', 'AGENT_MODEL_TERTIARY']) {
      expect(opencode).toContain(variable)
    }
    expect(opencode).toContain("'opencode/deepseek-v4.1-flash-free'")
    expect(opencode).not.toContain('OPENCODE_API_KEY')
  })
})

describe('Agents lancés par --agent sont primaires', () => {
  // Incident 2026-10-27 (issue #1334, run reviewer 40598684499) : `opencode run
  // --agent reviewer` répondait « agent "reviewer" is a subagent, not a primary
  // agent. Falling back to default agent » puis tournait comme dev-agent. Le
  // prompt de .opencode/agents/reviewer.md (qui porte la consigne « merge après
  // gate ») n'était donc jamais chargé : le modèle produisait un texte de review
  // et s'arrêtait, sans commentaire ni merge. Même piège pour tech-lead,
  // orchestrator et supervisor, tous lancés avec --agent.
  interface AgentConfigEntry {
    mode?: string
    permission?: { edit?: string; bash?: string }
  }
  interface OpencodeConfig {
    agent?: Record<string, AgentConfigEntry>
  }

  const readConfig = (): OpencodeConfig => {
    const raw: unknown = JSON.parse(readFileSync(join(process.cwd(), 'opencode.json'), 'utf8'))
    return raw as OpencodeConfig
  }

  const readAgentFrontmatterMode = (name: string): string | undefined => {
    const source = readFileSync(join(process.cwd(), '.opencode', 'agents', `${name}.md`), 'utf8')
    return /^mode:\s*(\S+)\s*$/m.exec(source)?.[1]
  }

  const workflowDir = join(process.cwd(), '.github', 'workflows')
  const workflowFiles = readdirSync(workflowDir).filter(f => f.endsWith('.yml'))
  const usedAgents = new Set<string>()
  for (const file of workflowFiles) {
    for (const match of readWorkflow(file).matchAll(/--agent\s+([A-Za-z0-9_-]+)/g)) {
      usedAgents.add(match[1])
    }
  }

  it('détecte les agents réellement passés à --agent', () => {
    expect([...usedAgents].sort()).toEqual(['orchestrator', 'reviewer', 'supervisor', 'tech-lead'])
  })

  it.each([...usedAgents])('%s est déclaré primary partout où il est défini', name => {
    const configMode = readConfig().agent?.[name]?.mode
    if (configMode !== undefined) expect(configMode).toBe('primary')
    expect(readAgentFrontmatterMode(name)).toBe('primary')
  })

  it('reviewer peut lancer gh pr review/merge (bash autorisé)', () => {
    expect(readConfig().agent?.reviewer?.mode).toBe('primary')
    expect(readConfig().agent?.reviewer?.permission?.bash).toBe('allow')
  })
})

describe('QA failures stay diagnosable', () => {
  // Un run QA à 0 combat ne laissait aucune trace exploitable : le bot prend une
  // capture à chaque échec (no-start, pve-locked, timeout, skip) mais elle
  // restait sur le runner, donc on ne pouvait pas dire POURQUOI.
  it('qa-tester.yml uploads the screenshotsDir resolved from qa-bot.config.js', () => {
    const qa = readWorkflow('qa-tester.yml')
    expect(qa).toContain('actions/upload-artifact@v4')
    expect(qa).toContain('if-no-files-found: ignore')
    const botDir = relative(process.cwd(), resolve(process.cwd(), 'qa', qaBotConfig.screenshotsDir))
    expect(qa).toContain(`path: ${botDir}/`)
  })
})

describe('Bookkeeping commits never consume a Pages build', () => {
  // La branche memory est un registre, jamais mergée dans master : chaque push
  // y déclenchait pourtant une preview Cloudflare pour rien (les commits de
  // mémoire n'affichaient aucun marqueur, contrairement à ceux du bot QA).
  it('memory-branch commits carry the skip markers', () => {
    expect(readWorkflow('opencode.yml')).toContain(
      'chore: update dev memory #$ISSUE_NUMBER [skip ci] [CF-Pages-Skip]'
    )
    expect(readWorkflow('reviewer.yml')).toContain(
      'chore: update reviewer memory [skip ci] [CF-Pages-Skip]'
    )
  })

  // Contre-exemple volontaire : un squash merge recopie les messages des commits
  // dans le corps du commit poussé sur master. Un marqueur posé sur une branche
  // de PR ferait donc sauter le déploiement de PRODUCTION au merge.
  it('PR-branch commits stay marker-free', () => {
    const opencode = readWorkflow('opencode.yml')
    expect(opencode).toMatch(/git commit -m "feat: auto-implement #\$ISSUE_NUMBER"\s*$/m)
    expect(opencode).toMatch(/git commit -m \\"docs: add vX\.Y\.Z patch notes[^\\]*\\" \|\| true/)
  })
})

describe('Campagnes — le DAG avance sans intervention humaine', () => {
  // 2026-10-18 (campagne #1201) : #1202 mergée → #1203 JAMAIS dispatchée. Le post-merge
  // ne relançait que les dépendants ayant déjà une PR ; une sous-issue neuve, elle,
  // n'était réclamée par personne, et la campagne s'arrêtait au premier maillon.
  it('reviewer.yml lance le dev-agent pour un dépendant sans PR', () => {
    const reviewer = readWorkflow('reviewer.yml')
    expect(reviewer).toContain('dispatching dev-agent for')
    expect(reviewer).toContain('gh workflow run opencode.yml -f issue_number=')
  })

  it('opencode.yml ne merge plus inline : il délègue au reviewer (qui relance le DAG)', () => {
    // Avant 2026-12 l'étape « PR déjà propre » fermait l'issue sans merger.
    const opencode = readWorkflow('opencode.yml')
    expect(opencode).toContain('gh workflow run reviewer.yml -f pr_number="$PR_NUMBER" -f ci_green=true')
    expect(opencode).not.toContain('Prêt pour merge manuel par le mainteneur')
  })
})

describe('DAG — la syntaxe réelle des dépendances est reconnue', () => {
  // 2026-10-18 : l'orchestrateur écrit `depends-on: ##1202` (double dièse, vérifié sur
  // #1203). Les parseurs en `#[0-9]+` ne voyaient AUCUNE dépendance : le dev-agent
  // démarrait sans ses prérequis et le post-merge ne détectait aucun dépendant.
  it('les parseurs tolèrent un ou plusieurs dièses', () => {
    for (const file of ['opencode.yml', 'reviewer.yml']) {
      expect(readWorkflow(file)).toContain('#+[0-9]+')
    }
    const re = new RegExp('depends-on:\\s*(#+[0-9]+[,\\s]*)*#+1202([^0-9]|$)', 'i')
    expect(re.test('/oc\ndepends-on: ##1202')).toBe(true)
    expect(re.test('depends-on: #1202')).toBe(true)
    expect(re.test('depends-on: #12021')).toBe(false)
  })

  // jq sépare les arguments d'une fonction par `;`. Avec une virgule, `test("re", "i")`
  // devient un FLUX (`test("re")` puis `test("i")`) : la regex « i » matche alors toute
  // issue contenant un i, soit toutes — mesuré 32/32 sur le dépôt. Fan-out N² garanti.
  it('les tests jq passent les flags avec un point-virgule, jamais une virgule', () => {
    expect(readWorkflow('reviewer.yml')).toContain('; "i"')
    for (const file of ['opencode.yml', 'reviewer.yml']) {
      expect(readWorkflow(file)).not.toContain('", "i")')
    }
  })
})

describe('DAG — extraction des dépendances (piège grep ERE)', () => {
  // `[,\s]` en ERE grep n'est PAS « virgule ou blanc » : c'est l'ensemble des caractères
  // littéraux {',', '\', 's'}. Mesuré le 2026-10-18 sur #1209 :
  //   `depends-on: ##1203 ##1207` -> seule « 1203 » était extraite
  // donc le gate « toutes les dépendances sont fermées » laissait partir un dépendant
  // alors que #1207 était encore ouverte. La forme POSIX correcte est `[,[:space:]]`.
  it('utilise [[:space:]] et non \\s dans les classes de caractères', () => {
    for (const file of ['opencode.yml', 'reviewer.yml']) {
      const wf = readWorkflow(file)
      expect(wf).toContain('([,[:space:]]*#+[0-9]+)*')
      expect(wf).not.toContain('([,\\s]*#+[0-9]+)*')
    }
  })
})

describe('Watchdog — filets de sécurité (PR orphelines & fin de campagne)', () => {
  // Deux angles morts mesurés le 2026-10-18, tous les deux laissés pour compte par le sweep :
  //  1. PR de bot dont le run `pull_request` est retenu par GitHub (action_required, ZÉRO
  //     job) : aucun check n'est JAMAIS attaché, donc rien ne déclenche le reviewer. #1223
  //     a attendu 1h36, #1227 1h54 — le passage de 20:37 a raté #1227 de 4 minutes
  //     (56 min < seuil 60). Les PR sans check passent donc au seuil 30 min, et reçoivent
  //     le REVIEWER (qui exécute sa propre gate), plus un redispatch CI sans effet.
  //  2. Le dispatch du supervisor ne vit que dans reviewer.yml : quand la dernière
  //     sous-issue est mergée par une autre voie, le parent reste ouvert pour toujours
  //     (9/9 sous-issues fermées, #1201 encore ouverte à 19:41).
  const wd = readWorkflow('watchdog.yml')

  it('déclenche le reviewer (pas la CI) pour une PR sans check dès 30 min', () => {
    expect(wd).toContain('if [ "$AGE_MIN" -lt 30 ]')
    expect(wd).toContain('gh workflow run reviewer.yml -f pr_number="$PR_NUMBER"')
    expect(wd).not.toContain('gh workflow run ci.yml --ref "$HEAD_REF"')
  })

  it('ne rejuge jamais deux fois le même commit (anti-tempête)', () => {
    // Sans ça, une PR bloquée brûlerait une gate complète (lint+tsc+tests+build) à
    // chaque passage horaire. Un push (nouveau SHA) réarme naturellement la règle.
    expect(wd).toContain('headRefOid')
    expect(wd).toContain('.state == \\"APPROVED\\" or .state == \\"CHANGES_REQUESTED\\"')
  })

  it('dispatche le supervisor quand toutes les sous-issues sont fermées', () => {
    expect(wd).toContain('mode=supervisor')
    // Claim anti-doublon + ré-armement si le run supervisor meurt sans livrer sa PR docs.
    expect(wd).toContain('supervisor-dispatched')
    // Le scan part des issues récemment actives : parcourir les ~160 labels campaign-*
    // historiques coûterait ~2-3 appels API chacun, à chaque passage horaire.
    expect(wd).toContain('sort:updated-desc')
  })
})

describe('Chaîne de modèles : watchdog + repli hors quota partagé (#tech-lead mort)', () => {
  // Incident 2026-11-01 → 2026-11-04 : les slugs `opencode/*-free` partagent un
  // quota PAR IP ET PAR JOUR UTC. Les runners GitHub partagent leurs IP, donc le
  // bucket est vide avant la première requête et les 3 modèles répondent
  // « Free usage limit reached ». Le CLI retente ~2 min par modèle, si bien que
  // tech-lead brûlait 24 min pour finir en échec, sans issue ni PR.
  //
  // Contrat : chaque tentative passe par le watchdog (coupe en ~3 s sur erreur
  // fatale) et un dernier recours Z.AI (GLM-4.5-Flash, gratuit, pas de Google)
  // est ajouté via le broker OIDC Cloudflare /api/zai-key (aucun secret GitHub)
  // — les slugs opencode restent prioritaires.
  const agentWorkflows = ['opencode.yml', 'reviewer.yml', 'tech-lead.yml']

  it.each(agentWorkflows)('%s invoque chaque modèle via le watchdog', file => {
    const source = readWorkflow(file)
    expect(source).toContain('scripts/run-agent-model.sh')
    // Aucun appel direct : sans watchdog, un quota épuisé coûte 2 min de retries
    // par modèle avant de rendre la main.
    expect(source).not.toMatch(/\bopencode run\b/)
  })

  it.each(agentWorkflows)('%s récupère la clé via le broker OIDC (Z.AI/GLM, pas de secret GitHub)', file => {
    const source = readWorkflow(file)
    expect(source).toContain('id-token: write')
    expect(source).toContain('/api/agent-key?provider=zai')
    expect(source).toContain('ACTIONS_ID_TOKEN_REQUEST_TOKEN')
    expect(source).toContain('MODELS+=("zai/glm-4.5-flash")')
    expect(source).not.toContain('secrets.ZAI_API_KEY')
    // Z.AI vient en DERNIER recours : un `MODELS=(` qui le contient en tête
    // ferait sortir les slugs opencode du chemin nominal.
    expect(source).not.toMatch(/MODELS=\(\s*"zai\//)
  })

  it('the configured agent models stay ahead of the broker fallback', () => {
    for (const file of agentWorkflows) {
      const source = readWorkflow(file)
      const primary = source.indexOf('"$AGENT_MODEL_PRIMARY"')
      expect(primary, file).toBeGreaterThanOrEqual(0)
      expect(source.indexOf('MODELS+=("zai/glm-4.5-flash")'), file).toBeGreaterThan(primary)
    }
  })

  it('le watchdog est un script versionné et exécutable', () => {
    const script = join(process.cwd(), 'scripts', 'run-agent-model.sh')
    const source = readFileSync(script, 'utf8')
    expect(source).toContain('Free usage limit reached')
    expect(source).toContain('Insufficient balance or no resource package')
    expect(source).toContain('exit 42')
    expect(statSync(script).mode & 0o111).not.toBe(0)
  })

  it('le broker OIDC vérifie le dépôt et ne fuit pas la clé sans jeton', () => {
    const broker = readFileSync(join(process.cwd(), 'functions', 'api', 'agent-key.ts'), 'utf8')
    expect(broker).toContain("EXPECTED_REPO = 'stxtxm/bitbrawler'")
    expect(broker).toContain("EXPECTED_AUD = 'bitbrawler-agents'")
    expect(broker).toContain('crypto.subtle.verify')
    expect(broker).toContain('ZAI_API_KEY')
  })

  it.each(agentWorkflows)('%s retente une seule fois sur surcharge transitoire (exit 45)', file => {
    const source = readWorkflow(file)
    // Incident 2026-12-31 (run 52868380407): surcharge Z.AI sans progression =>
    // watchdog exit 45, puis "All model attempts failed" sans retentative.
    expect(source).toContain('RETRY_TRANSIENT')
    expect(source).toContain('-eq 45')
    expect(source).toContain('sleep 60')
    // Un seul retry par modèle (flag armé puis consommé), pas de boucle infinie.
    expect(source).toMatch(/RETRY_TRANSIENT=0[\s\S]*?RETRY_TRANSIENT=1[\s\S]*?sleep 60/)
    // Ne jamais retenter quota/auth/slug/budget.
    expect(source).toContain('42/43/44/124')
  })

  it.each(agentWorkflows)('%s: le slug primaire par défaut est dans le catalogue', file => {
    const source = readWorkflow(file)
    // Incident 2027-01-02 (run 53222244754): subq-savant-1.4-free a été RETIRÉ
    // du catalogue opencode/*-free (ProviderModelNotFoundError, exit 44 en ~4s
    // à chaque run). Sans variable repo, le défaut codé ici est utilisé tel quel.
    // Si le provider retire encore ce slug, ce test doit échouer bruyamment —
    // vérifier avec `opencode models | grep '^opencode/'` avant de changer.
    // Cible la ligne d'affectation du défaut (un commentaire peut citer l'incident).
    expect(source).not.toMatch(/AGENT_MODEL_PRIMARY:[^\n]*subq-savant/)
    expect(source).toContain("'opencode/deepseek-v4.1-flash-free'")
  })
})

describe('Fraîcheur du déploiement — le watchdog doit voir la prod gelée (#1228)', () => {
  // La prod a servi pendant des jours un bundle antérieur à master : HTTP 200,
  // QA verte, aucun crash. Le seul signal était le CONTENU du bundle (prix shop
  // 24/48/41/73 au lieu de 27/53/45/80). Le watchdog sonde désormais ces
  // marqueurs et ouvre/ferme un ticket `deploy-stale`.
  const wd = readWorkflow('watchdog.yml')

  it('sonde la prod à chaque passage', () => {
    expect(wd).toContain('scripts/check-deploy-freshness.ts --issue')
  })

  it('la sonde ne fait jamais échouer le run quand la prod est stale', () => {
    // --issue => exit 0 même si stale (le ticket est le signal) ; seul un site
    // injoignable (exit 2) laisse le run rouge.
    expect(wd).toContain('npx --yes tsx scripts/check-deploy-freshness.ts --issue')
  })

  it('les marqueurs sondés existent bien dans le dépôt', () => {
    const revSource = readFileSync(join(process.cwd(), 'src', 'components', 'sprite', 'PixelGridCanvas.tsx'), 'utf8')
    const offersSource = readFileSync(join(process.cwd(), 'src', 'data', 'shopConstants.ts'), 'utf8')
    expect(revSource).toMatch(/SPRITE_RENDER_REV\s*=\s*'[^']+'/)
    expect(offersSource).toMatch(/price:\s*\d+/)
  })
})

describe('Prompts des workflows : sûrs pour le shell (tech-lead mort 2026-11-08)', () => {
  // Incident : le PROMPT du tech-lead est une chaîne bash entre guillemets
  // doubles. La consigne ajoutée par db838b2d contenait des backticks
  // (`websearch`, `webfetch`, `explore`) ET des guillemets doubles internes
  // ("idle RPG ..."). Bash a donc exécuté `websearch`, `webfetch`, `explore`
  // et `RPG` comme des commandes (exit 127) avant même de lancer l'agent :
  // deux runs tech-lead morts en 1 s, sans issue ni PR.
  const workflowDir = join(process.cwd(), '.github', 'workflows')
  const workflowFiles = readdirSync(workflowDir).filter(f => f.endsWith('.yml'))

  /** Lignes réellement interprétées par bash (`run:` inline ou bloc `|`). */
  const runBlockLines = (source: string): Array<{ line: string; number: number }> => {
    const lines = source.split('\n')
    const collected: Array<{ line: string; number: number }> = []

    for (let i = 0; i < lines.length; i += 1) {
      const match = /^(\s*)run:\s*(\|.*)$/.exec(lines[i])
      if (!match) {
        const inline = /^(\s*)run:\s+(.+)$/.exec(lines[i])
        if (inline) collected.push({ line: inline[2], number: i + 1 })
        continue
      }

      const baseIndent = match[1].length
      for (let j = i + 1; j < lines.length; j += 1) {
        const line = lines[j]
        if (line.trim() === '') continue
        const indent = line.length - line.trimStart().length
        if (indent <= baseIndent) break
        // Les commentaires du script ne sont pas interprétés par bash.
        if (!line.trimStart().startsWith('#')) {
          collected.push({ line, number: j + 1 })
        }
      }
    }

    return collected
  }

  it.each(workflowFiles)('%s ne contient aucun backtick non échappé dans ses scripts bash', file => {
    // Un backtick est sûr uniquement s'il est échappé (\`) — jamais nu.
    const offending = runBlockLines(readWorkflow(file)).filter(({ line }) => /(^|[^\\])`/.test(line))

    expect(offending).toEqual([])
  })

  it('le prompt reviewer échappe les guillemets de ses commandes de verdict', () => {
    // 2026-11-23 : un guillemet nu autour de « Revue OK — merge manuel requis
    // (gros impact) » a rendu le script bash invalide (syntax error near '('),
    // tuant 4 reviews sur 5 sans jamais lancer de modèle.
    const reviewer = readWorkflow('reviewer.yml')
    expect(reviewer).toContain('--body \\"✅ Revue IA OK')
    expect(reviewer).toContain('--body \\"...en français, actionnable...\\"')
  })

  it('le prompt tech-lead ne ferme pas sa chaîne sur un guillemet interne', () => {
    const source = readWorkflow('tech-lead.yml')
    const start = source.indexOf('PROMPT="Tu es le tech-lead')
    expect(start).toBeGreaterThanOrEqual(0)

    // Le bloc se termine à la première ligne suivante qui se termine par un
    // guillemet double (la fermeture réelle de la chaîne bash).
    const afterStart = source.slice(start)
    const lines = afterStart.split('\n')
    const closingIndex = lines.findIndex((line, index) => index > 0 && /"\s*$/.test(line))
    expect(closingIndex).toBeGreaterThan(0)

    const body = lines.slice(1, closingIndex).join('\n')
    // Hors ${VAR:-"défaut"}, un guillemet double nu terminerait la chaîne et
    // ferait exécuter la suite du texte comme une commande.
    const unescaped = body
      .replace(/\$\{[^}]*\}/g, '')
      .split('\n')
      .filter(line => /(^|[^\\])"/.test(line))

    expect(unescaped).toEqual([])
  })
})

describe('Tech-lead — le filtre de dispatch /oc est vérifié en l’exécutant', () => {
  // Le vrai script bash est exécuté avec un faux `gh` pour vérifier les règles de
  // claim, de DAG et de débit, pas une réimplémentation.
  //
  // Ces tests extraient donc le vrai bloc `run:` de l'étape de dispatch, le font
  // tourner sous bash avec un faux `gh` sur le PATH, et lisent ce qu'il a réclamé
  // et dispatché. Le faux `gh api` sert les lignes qu'on lui donne : le tri,
  // l'exclusion des PRs et le plafond sont vérifiés par assertions de source.
  const source = readWorkflow('tech-lead.yml')

  /** Bloc `run:` d'une étape nommée, désindenté (GitHub le passe tel quel à bash). */
  const stepRunScript = (workflow: string, stepNamePrefix: string): string => {
    const lines = workflow.split('\n')
    const stepStart = lines.findIndex(line => line.trim().startsWith('- name:') && line.trim().includes(stepNamePrefix))
    if (stepStart === -1) throw new Error(`étape « ${stepNamePrefix} » introuvable`)

    let runStart = -1
    for (let i = stepStart + 1; i < lines.length; i += 1) {
      // Une nouvelle étape commence : le `run:` de celle-ci n'existe pas.
      if (/^\s*- name:/.test(lines[i])) break
      if (/^\s*run:\s*\|\s*$/.test(lines[i])) {
        runStart = i
        break
      }
    }
    if (runStart === -1) throw new Error(`étape « ${stepNamePrefix} » sans bloc run: |`)

    const runIndent = lines[runStart].length - lines[runStart].trimStart().length
    const body: string[] = []
    for (let i = runStart + 1; i < lines.length; i += 1) {
      const line = lines[i]
      if (line.trim() === '') {
        body.push('')
        continue
      }
      if (line.length - line.trimStart().length <= runIndent) break
      body.push(line)
    }

    const indents = body.filter(line => line.trim() !== '').map(line => line.length - line.trimStart().length)
    const dedent = Math.min(...indents)
    return `${body.map(line => (line.trim() === '' ? '' : line.slice(dedent))).join('\n')}\n`
  }

  const hasShellTools = (): boolean =>
    spawnSync('bash', ['-c', 'command -v jq >/dev/null 2>&1 && command -v base64 >/dev/null 2>&1 && command -v mktemp >/dev/null 2>&1'], {
      encoding: 'utf8',
    }).status === 0

  it('extrait bien le script de dispatch (garde du helper)', () => {
    const script = stepRunScript(source, 'Dispatch OpenCode for /oc issues')
    expect(script).toContain('gh api')
  })

  describe.skipIf(!hasShellTools())('exécution du filtre réel avec un faux gh', () => {
    // GitHub Actions crée les issues avec `github-actions[bot]`, mais l'API renvoie
    // aussi `app/github-actions` et `opencode-agent` selon la voie de création.
    const BOT = 'github-actions[bot]'
    const creation = (n: number, author: string, createdAt: string, body: string, labels: string[] = [], title = '') =>
      Buffer.from(
        JSON.stringify({
          number: n,
          title,
          user: { login: author },
          created_at: createdAt,
          body,
          labels: labels.map(name => ({ name })),
        })
      ).toString('base64')

    const rows = [
      // 1 - bot, /oc, aucun label → dispatch (sur plusieurs jours de cadre)
      creation(9001, BOT, '2026-11-17T18:00:00Z', 'Corrige le calcul des dégâts.\n\n/oc'),
      // déjà réclamée par un run concurrent → skip (anti fan-out N²)
      creation(9002, BOT, '2026-11-17T18:00:00Z', '/oc', ['dispatched']),
      // vieille issue du créneau fixe (ven 6+ jours) → dispatch aussi : on
      // ne retire plus les issues /oc qui n'ont pas encore de PR, justement
      // parce que GitHub ne signale jamais leur création au tech-lead.
      creation(9003, BOT, '2026-11-16T00:00:00Z', '/oc'),
      // humain → dispatch aussi (le rôle du tech-lead, ce n'est pas de bloquer /oc)
      creation(9004, 'stxtxm', '2026-11-18T23:00:00Z', '/oc'),
      // aucun déclencheur → skip
      creation(9005, BOT, '2026-11-18T23:00:00Z', 'Proposition majeure, sans déclencheur.'),
      // app/github-actions + auto-generated sans dispatched → dispatch
      creation(9006, 'app/github-actions', '2026-11-18T23:00:00Z', '/oc', ['auto-generated']),
      // horodatage tardif, déclencheur présent → dispatch
      creation(9007, 'opencode-agent', '2026-11-17T00:30:00Z', '/oc'),
      // "/oc" dans backticks (casse réelle #1382/#1377) → skip : les
      // délimiteurs exigés par le trigger ne sont pas là.
      creation(9008, BOT, '2026-11-18T23:00:00Z', 'Pas de `/oc` volontairement, voir la proposition.'),
      // apparemment sans /oc → skip
      creation(9009, BOT, '2026-11-18T23:00:00Z', 'Issue sans déclencheur explicite, voir la proposition.'),
      // casse indifférente (grep -i) → dispatch
      creation(9010, BOT, '2026-11-18T22:00:00Z', '/OC'),
      // forme longue du déclencheur → dispatch. Le motif essaie `oc` d'abord ;
      // sans retour arrière sur l'alternative, « /opencode » serait ignoré.
      creation(9011, BOT, '2026-11-18T21:00:00Z', 'Implémente la proposition.\n\n/opencode'),
      // claim au MILIEU d'une liste de labels → skip : `(^|,)dispatched(,|$)`
      // ne doit pas dépendre de la position du label dans la liste.
      creation(9012, BOT, '2026-11-18T20:00:00Z', '/oc', ['bug', 'dispatched', 'campaign-42']),
      // label plus long COMMENÇANT par « dispatched » → skip (label non ancré
      // suffisant à la masque manuelle, retour arrière impossible)
      creation(9013, BOT, '2026-11-18T19:00:00Z', '/oc', ['dispatched-by-watchdog']),
      // proposition légère sans /oc → dispatch + /oc ajouté au corps
      creation(9014, BOT, '2026-11-18T18:00:00Z', 'Petite proposition sans declencheur.', ['proposition'], 'Proposition: ajouter un filtre'),
      // proposition majeure → dispatch vers l'orchestrator (/proposal ajouté) :
      // depuis 2026-12 la validation humaine se fait sur la PR majeure, plus
      // sur l'issue (#1450 restait bloquée à vie).
      creation(9015, BOT, '2026-11-18T17:00:00Z', 'Type: Proposition', ['proposition'], 'Proposition majeure: guilde complete'),
      // effort 4+ → dispatch orchestrator (/proposal)
      creation(9016, BOT, '2026-11-18T16:00:00Z', 'Type: Proposition. Effort: 4', ['proposition'], 'Proposition: refonte totale'),
      // "Type: Proposition" dans le corps, titre neutre → dispatch
      creation(9017, BOT, '2026-11-18T15:00:00Z', 'Type: Proposition — petit ajustement.', [], 'Ajuster le taux de loot'),
      // label auto-dev sans /oc → dispatch (+ /oc ajouté)
      creation(9018, 'stxtxm', '2026-11-18T14:00:00Z', 'Ajouter un monstre de glace.', ['auto-dev'], 'feat: monstre de glace'),
      // opt-out humain no-auto, même avec /oc → skip
      creation(9019, BOT, '2026-11-18T13:00:00Z', '/oc', ['no-auto']),
      // migration SQL (titre ou label) → jamais en dev auto
      creation(9020, BOT, '2026-11-18T12:00:00Z', 'ALTER TABLE x\n\n/oc', [], 'Migration: colonne essence'),
      creation(9021, BOT, '2026-11-18T11:00:00Z', '/oc', ['migration']),
      // sous-issue avec /oc → l'orchestrateur reste seul maître du DAG
      creation(9022, BOT, '2026-11-18T10:00:00Z', '/oc', ['sub-issue', 'campaign-42']),
    ]
    const onlyIssues = (...numbers: number[]) =>
      rows.filter(row => numbers.includes(JSON.parse(Buffer.from(row, 'base64').toString()).number))

    type DispatchRun = {
      status: number | null
      stdout: string
      stderr: string
      /** Appels du faux `gh`, dans l'ordre où le script les a faits. */
      calls: string[]
    }

    // Chaque test rejoue le filtre dans SON propre répertoire temporaire (script,
    // faux `gh`, liste d'issues, journal d'appels) et le supprime en sortant : rien
    // n'est partagé entre deux tests, donc chacun passe seul (`-t`, `.only`, ordre
    // aléatoire) sans dépendre d'un fichier /tmp écrit par un autre.
    const runFilterOnce = (issueRows = rows, failClaimIssue?: number): DispatchRun => {
      const workdir = mkdtempSync(join(tmpdir(), 'tech-lead-dispatch-'))
      try {
        const scriptPath = join(workdir, 'dispatch.sh')
        writeFileSync(scriptPath, stepRunScript(source, 'Dispatch OpenCode for /oc issues'))
        writeFileSync(join(workdir, 'issues.txt'), `${issueRows.join('\n')}\n`)
        const logPath = join(workdir, 'gh-calls.log')
        writeFileSync(logPath, '')

        // Faux `gh` : journalise chaque appel (l'ordre compte pour le claim), et
        // sert les lignes d'issues à `gh api`. Aucun accès réseau.
        const fakeGh = join(workdir, 'gh')
        writeFileSync(
          fakeGh,
          `#!/usr/bin/env bash
printf '%s\\n' "\${*//$'\\n'/ }" >> "$GH_STUB_LOG"
if [ "$1" = "api" ]; then cat "$GH_STUB_ISSUES"; fi
if [ "$1" = "issue" ] && [ "$2" = "edit" ] && [ "$3" = "$GH_STUB_FAIL_CLAIM" ] && [ "$4" = "--add-label" ]; then exit 1; fi
exit 0
`
        )
        chmodSync(fakeGh, 0o755)

        const result = spawnSync('bash', ['-eo', 'pipefail', scriptPath], {
          cwd: workdir,
          encoding: 'utf8',
          timeout: 30_000,
          env: {
            ...process.env,
            PATH: `${workdir}:${process.env.PATH}`,
            GITHUB_REPOSITORY: 'stxtxm/bitbrawler',
            GH_STUB_ISSUES: join(workdir, 'issues.txt'),
            GH_STUB_LOG: logPath,
            GH_STUB_FAIL_CLAIM: failClaimIssue === undefined ? '' : String(failClaimIssue),
          },
        })

        return {
          status: result.status,
          stdout: result.stdout ?? '',
          stderr: result.stderr ?? '',
          calls: readFileSync(logPath, 'utf8').split('\n').filter(Boolean),
        }
      } finally {
        rmSync(workdir, { recursive: true, force: true })
      }
    }

    it('ne dispatch pas les issues sans /oc ou avec claim (anti-fanout', () => {
      const run = runFilterOnce()
      expect(run.stderr).toBe('')
      expect(run.status, `sortie : ${run.stdout}${run.stderr}`).toBe(0)

      const dispatched = run.calls
        .map(call => /^workflow run opencode\.yml -f issue_number=(\d+)$/.exec(call))
        .filter((match): match is RegExpExecArray => match !== null)
        .map(match => match[1])

      // Les anciennes issues restent éligibles, mais un run ne lance que trois racines.
      expect(dispatched).toEqual(['9001', '9003', '9004'])
      expect(run.stdout).toContain('Dispatching OpenCode workflow for issue #9001...')
      expect(run.stdout).toContain('Dispatch cap reached (3 root issues).')
    })

    it('ajoute /oc au corps des propositions legères et des issues auto-dev avant de les dispatcher', () => {
      const run = runFilterOnce(onlyIssues(9014, 9017, 9018))
      expect(run.status, `sortie : ${run.stdout}${run.stderr}`).toBe(0)
      const bodyCalls = run.calls.filter(call => /^issue edit 90(14|17|18) --body /.test(call))
      expect(bodyCalls.length).toBe(3)
      expect(bodyCalls.every(call => / \/oc$/.test(call))).toBe(true)
    })

    it('route les propositions majeures vers l’orchestrator (/proposal), jamais bloquées', () => {
      const run = runFilterOnce(onlyIssues(9015, 9016))
      expect(run.status, `sortie : ${run.stdout}${run.stderr}`).toBe(0)
      const bodyCalls = run.calls.filter(call => /^issue edit 90(15|16) --body /.test(call))
      expect(bodyCalls.length).toBe(2)
      expect(bodyCalls.every(call => / \/proposal$/.test(call))).toBe(true)
    })

    it('ne touche jamais aux issues no-auto ni aux migrations SQL', () => {
      const run = runFilterOnce(onlyIssues(9019, 9020, 9021))
      expect(run.calls.some(call => /90(19|20|21)/.test(call))).toBe(false)
    })

    it('ne dispatch jamais les sous-issues hors du gate de dépendances', () => {
      const run = runFilterOnce(onlyIssues(9022))
      expect(run.status, `sortie : ${run.stdout}${run.stderr}`).toBe(0)
      expect(run.calls.some(call => /issue_number=9022/.test(call))).toBe(false)
    })

    it('réclame chaque issue (label dispatched) AVANT de la dispatcher', () => {
      // Claim avant dispatch = la garantie anti fan-out : deux scans concurrents
      // doivent voir le label posé par le premier. L'inverse a produit ~200 runs
      // et des doublons d'issues (#940/#950, 2026-09-11).
      const run = runFilterOnce()
      expect(run.status, `sortie : ${run.stdout}${run.stderr}`).toBe(0)
      const calls = run.calls
      for (const number of ['9001', '9003', '9004']) {
        const claim = calls.indexOf(`issue edit ${number} --add-label dispatched`)
        const dispatch = calls.indexOf(`workflow run opencode.yml -f issue_number=${number}`)
        expect(claim, `#${number} jamais réclamée`).toBeGreaterThan(-1)
        expect(dispatch).toBeGreaterThan(claim)
      }
      expect(calls.some(call => /issue edit (9002|9005|9008|9009|9012|9022) /.test(call))).toBe(false)
    })

    it('n’expédie pas une issue si le claim dispatched échoue', () => {
      const run = runFilterOnce(onlyIssues(9001), 9001)
      expect(run.status, `sortie : ${run.stdout}${run.stderr}`).toBe(0)
      expect(run.stdout).toContain('Could not claim issue #9001; skipping dispatch.')
      expect(run.calls).toContain('issue edit 9001 --add-label dispatched')
      expect(run.calls.some(call => call === 'workflow run opencode.yml -f issue_number=9001')).toBe(false)
    })

    it('la liste d’issues passe par un fichier temporaire unique, pas un /tmp partagé', () => {
      // Deux exécutions simultanées (tests en parallèle, rerun local) écriraient
      // dans le même /tmp/tech-lead-issues.txt : l'une lirait les lignes de
      // l'autre, et le journal du faux gh ne correspondrait plus.
      const script = stepRunScript(source, 'Dispatch OpenCode for /oc issues')
      expect(script).not.toContain('/tmp/tech-lead-issues.txt')
      expect(script).toContain('mktemp')
    })

    it('la requête API exclut les PRs et le débit des dispatchs est borné', () => {
      // Le bouchon sert des lignes déjà filtrées : ce que le script DEMANDE à
      // GitHub doit donc être vérifié sur la source.
      const script = stepRunScript(source, 'Dispatch OpenCode for /oc issues')
      expect(script).toContain('gh api --paginate')
      expect(script).toContain('issues?state=open&sort=created&direction=desc&per_page=100')
      expect(script).toContain('select(.pull_request | not)')
      expect(script).toContain('MAX_DISPATCHES=3')
      expect(script).toContain("grep -qiE '(^|,)sub-issue(,|$)'")
    })
  })
})

describe('Workflow contracts: double quotes in `if:` conditions (#1400)', () => {
  it('no workflow `if:` line uses double-quoted string literals', () => {
    // GitHub Actions rejecte les doubles quotes dans les conditions `if:`
    // (« You must use single quotes around string literals ») : un `if:`
    // pareil refusait le workflow lui-même — 0 job, sans log utile (#1400 :
    // zéro stat QA depuis 2026-11-20). Le YAML valide en parse, mais
    // l'expression est rejetée au chargement — le garde-fou scanne les
    // lignes `if:` uniquement (les `${{ }}` dans un `run:` ne sont pas
    // concernés).
    const workflowsDir = join(process.cwd(), '.github', 'workflows')
    const files = readdirSync(workflowsDir).filter((f) => f.endsWith('.yml'))
    expect(files.length).toBeGreaterThan(0)
    const offenders: string[] = []
    for (const file of files) {
      const lines = readFileSync(join(workflowsDir, file), 'utf8').split('\n')
      lines.forEach((line, index) => {
        if (/^\s*if:/.test(line) && line.includes('"')) {
          offenders.push(`${file}:${index + 1}: ${line.trim()}`)
        }
      })
    }
    expect(offenders).toEqual([])
  })
})

describe('Workflow contracts: /oc trigger must end its line (tech-lead dispatch)', () => {
  // Une mention « SANS /oc avec ... » dans une issue de proposition majeure a
  // fait dispatcher #1144 par le tech-lead : le trigger doit terminer sa ligne.
  const OC_TRIGGER = '(^|[[:space:]])/(oc|opencode|proposal)[[:space:]]*$'
  const matches = (body: string): boolean =>
    spawnSync('grep', ['-qiE', OC_TRIGGER], { input: body }).status === 0

  it('tech-lead.yml and opencode.yml use the line-ending trigger regex', () => {
    expect(readWorkflow('tech-lead.yml')).toContain(`grep -qiE '${OC_TRIGGER}'`)
    expect(readWorkflow('opencode.yml')).toContain(`grep -qiE '${OC_TRIGGER}'`)
  })

  it('a /oc cited in prose does not trigger', () => {
    expect(matches('Migration dédiée SANS /oc avec SQL exact.\n')).toBe(false)
    expect(matches('Type: Proposition majeure (pas de /oc)\n')).toBe(false)
  })

  it('a /oc ending a line (alone or after text) still triggers', () => {
    expect(matches('Feature X\n\n/oc\n')).toBe(true)
    expect(matches('Phrase unique. /oc\n')).toBe(true)
  })
})

describe('Pipeline auto-dev : contrats opencode.yml, watchdog.yml et garde-fou SQL', () => {
  const opencode = readWorkflow('opencode.yml')
  const reviewer = readWorkflow('reviewer.yml')
  const watchdog = readWorkflow('watchdog.yml')

  const extractStepRun = (workflow: string, stepNamePrefix: string): string => {
    const lines = workflow.split('\n')
    const stepStart = lines.findIndex(line => line.trim().startsWith('- name:') && line.trim().includes(stepNamePrefix))
    if (stepStart === -1) throw new Error(`étape « ${stepNamePrefix} » introuvable`)
    let runStart = -1
    for (let i = stepStart + 1; i < lines.length; i += 1) {
      if (/^\s*- name:/.test(lines[i])) break
      if (/^\s*run:\s*\|\s*$/.test(lines[i])) {
        runStart = i
        break
      }
    }
    if (runStart === -1) throw new Error(`étape « ${stepNamePrefix} » sans bloc run: |`)
    const runIndent = lines[runStart].length - lines[runStart].trimStart().length
    const body: string[] = []
    for (let i = runStart + 1; i < lines.length; i += 1) {
      const line = lines[i]
      if (line.trim() === '') {
        body.push('')
        continue
      }
      if (line.length - line.trimStart().length <= runIndent) break
      body.push(line)
    }
    const indents = body.filter(line => line.trim() !== '').map(line => line.length - line.trimStart().length)
    const dedent = Math.min(...indents)
    return `${body.map(line => (line.trim() === '' ? '' : line.slice(dedent))).join('\n')}\n`
  }

  it('opencode.yml sérialise les runs par issue et accepte auto-dev sur labeled/opened/edited', () => {
    expect(opencode).toMatch(/^concurrency:/m)
    expect(opencode).toContain('cancel-in-progress: false')
    expect(opencode).toContain("github.event.label.name == 'auto-dev'")
    expect(opencode).toContain("',auto-dev,'")
  })

  it('opencode.yml n’échappe jamais ${{ github.repository }} avec un antislash', () => {
    // Un `\${{ github.repository }}` est évalué par GitHub en `\owner/repo` avant bash,
    // cassant l'API GitHub (HTTP 404) lors du dispatch des sous-issues de l'orchestrator.
    expect(opencode).not.toContain('\\${{')
  })

  it('opencode.yml vérifie le contexte avant npm ci et coupe si REAL_TRIGGER != true', () => {
    const resolveIdx = opencode.indexOf('- name: Resolve issue context')
    const npmCiIdx = opencode.indexOf('- name: Install dependencies')
    const branchIdx = opencode.indexOf('- name: Create branch')
    expect(resolveIdx).toBeGreaterThan(-1)
    expect(npmCiIdx).toBeGreaterThan(resolveIdx)
    expect(branchIdx).toBeGreaterThan(resolveIdx)

    const branchStep = opencode.slice(branchIdx, opencode.indexOf('- name: Verify rebase integrity'))
    expect(branchStep).toContain("if: env.REAL_TRIGGER == 'true'")
  })

  it('le détecteur de migration SQL ignore les fichiers de test et les lignes non ajoutées', () => {
    for (const wf of [opencode, reviewer]) {
      expect(wf).toContain('\\/test\\/')
      expect(wf).toContain('^\\+[^+]')
    }
    // Rejoue exactement le filtre awk+grep sur un diff de fichier test contenant ALTER TABLE
    const testDiff = [
      'diff --git a/src/test/unit/workflow-integrity.test.ts b/src/test/unit/workflow-integrity.test.ts',
      '--- a/src/test/unit/workflow-integrity.test.ts',
      '+++ b/src/test/unit/workflow-integrity.test.ts',
      '@@ -1,1 +1,2 @@',
      "+  creation(9020, BOT, '2026-11-18T12:00:00Z', 'ALTER TABLE x', [], 'Migration: x'),",
    ].join('\n')
    const prodDiff = [
      'diff --git a/src/api/sync.ts b/src/api/sync.ts',
      '--- a/src/api/sync.ts',
      '+++ b/src/api/sync.ts',
      '@@ -1,1 +1,2 @@',
      '+  await db.query("ALTER TABLE characters ADD COLUMN foo INT");',
    ].join('\n')
    const filterCmd =
      "awk '/^diff --git/{f=0} /^diff --git.*\\.(ts|tsx|sql)$/{f=1} /^diff --git.*(\\/test\\/|\\.test\\.|\\.spec\\.)/{f=0} f && /^\\+[^+]/' | grep -qiE '(ALTER TABLE|CREATE TABLE|DROP TABLE|CREATE INDEX|ALTER COLUMN)'"
    expect(spawnSync('bash', ['-c', filterCmd], { input: testDiff }).status).toBe(1)
    expect(spawnSync('bash', ['-c', filterCmd], { input: prodDiff }).status).toBe(0)
  })

  const hasShell =
    spawnSync('bash', ['-c', 'command -v jq >/dev/null 2>&1 && command -v base64 >/dev/null 2>&1 && command -v mktemp >/dev/null 2>&1']).status === 0

  describe.skipIf(!hasShell)('exécution de Resolve issue context (opencode.yml)', () => {
    const runResolve = (opts: {
      eventName: string
      action?: string
      label?: string
      mode?: string
      issue: { state: string; title: string; body: string; labels: string[] }
    }) => {
      const dir = mkdtempSync(join(tmpdir(), 'opencode-resolve-'))
      try {
        const script = extractStepRun(opencode, 'Resolve issue context')
        expect(script).not.toContain('${{')
        const scriptPath = join(dir, 'resolve.sh')
        writeFileSync(scriptPath, script)
        const envFile = join(dir, 'github.env')
        writeFileSync(envFile, '')
        const callsLog = join(dir, 'gh.log')
        writeFileSync(callsLog, '')
        const issueJson = JSON.stringify({
          state: opts.issue.state,
          title: opts.issue.title,
          body: opts.issue.body,
          labels: opts.issue.labels.map(name => ({ name })),
        })
        const fakeGh = join(dir, 'gh')
        writeFileSync(
          fakeGh,
          `#!/usr/bin/env bash
printf '%s\\n' "\${*//$'\\n'/ }" >> "$GH_LOG"
if [ "$1" = "issue" ] && [ "$2" = "view" ]; then
  printf '%s\\n' "$FAKE_ISSUE_JSON"
fi
exit 0
`,
        )
        chmodSync(fakeGh, 0o755)
        const res = spawnSync('bash', ['-eo', 'pipefail', scriptPath], {
          cwd: dir,
          encoding: 'utf8',
          timeout: 15_000,
          env: {
            ...process.env,
            PATH: `${dir}:${process.env.PATH}`,
            GITHUB_ENV: envFile,
            GH_LOG: callsLog,
            FAKE_ISSUE_JSON: issueJson,
            EVENT_NAME: opts.eventName,
            EVENT_ACTION: opts.action ?? '',
            EVENT_LABEL: opts.label ?? '',
            WORKFLOW_MODE: opts.mode ?? '',
            ISSUE_NUMBER_INPUT: '1450',
            ISSUE_NUMBER_EVENT: '1450',
            PR_NUMBER_REVIEW: '',
          },
        })
        const envOut = readFileSync(envFile, 'utf8')
        const trigger = /^REAL_TRIGGER=(.+)$/m.exec(envOut)?.[1]
        const calls = readFileSync(callsLog, 'utf8').split('\n').filter(Boolean)
        return { status: res.status, out: `${res.stdout}${res.stderr}`, trigger, calls }
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }

    it('déclenche sur issues:labeled auto-dev et nettoie dev-retry-* / needs-human', () => {
      const r = runResolve({
        eventName: 'issues',
        action: 'labeled',
        label: 'auto-dev',
        issue: { state: 'OPEN', title: 'feat: QA', body: 'Sans /oc', labels: ['auto-dev', 'dev-retry-2', 'needs-human'] },
      })
      expect(r.status, r.out).toBe(0)
      expect(r.trigger).toBe('true')
      expect(r.calls).toContain('issue edit 1450 --remove-label dev-retry-2')
      expect(r.calls).toContain('issue edit 1450 --remove-label needs-human')
    })

    it('ignore un autre label même si le corps contient /oc', () => {
      const r = runResolve({
        eventName: 'issues',
        action: 'labeled',
        label: 'bug',
        issue: { state: 'OPEN', title: 'fix: bug', body: '/oc', labels: ['bug'] },
      })
      expect(r.status, r.out).toBe(0)
      expect(r.trigger).toBe('false')
    })

    it('bloque les issues fermées, no-auto ou migration même avec auto-dev', () => {
      expect(
        runResolve({
          eventName: 'issues',
          action: 'labeled',
          label: 'auto-dev',
          issue: { state: 'CLOSED', title: 'feat: x', body: '', labels: ['auto-dev'] },
        }).trigger,
      ).toBe('false')

      expect(
        runResolve({
          eventName: 'issues',
          action: 'labeled',
          label: 'auto-dev',
          issue: { state: 'OPEN', title: 'feat: x', body: '', labels: ['auto-dev', 'no-auto'] },
        }).trigger,
      ).toBe('false')

      expect(
        runResolve({
          eventName: 'workflow_dispatch',
          issue: { state: 'OPEN', title: 'Migration: add col', body: 'ALTER TABLE x', labels: ['auto-dev'] },
        }).trigger,
      ).toBe('false')
    })
  })

  describe.skipIf(!hasShell)('exécution du filet auto-dev dans watchdog.yml', () => {
    it('rattrape les issues auto-dev sans claim/PR, respecte opt-out, PR ouverte, DAG et plafond 3 retries', () => {
      const dir = mkdtempSync(join(tmpdir(), 'watchdog-sweep-'))
      try {
        const script = extractStepRun(watchdog, 'Sweep undispatched auto-dev / /oc issues')
        expect(script).not.toContain('${{')
        const scriptPath = join(dir, 'sweep.sh')
        writeFileSync(scriptPath, script)
        const row = (n: number, title: string, body: string, labels: string[]) =>
          Buffer.from(
            JSON.stringify({
              number: n,
              title,
              body,
              labels: labels.map(name => ({ name })),
            }),
          ).toString('base64')

        const rows = [
          // 101: auto-dev sans dispatched ni PR -> doit être claim + dispatch
          row(101, 'feat: lost webhook', 'Description sans slash', ['auto-dev']),
          // 102: déjà dispatched -> skip
          row(102, 'feat: in flight', 'Body', ['auto-dev', 'dispatched']),
          // 103: no-auto -> skip
          row(103, 'feat: opt out', 'Body', ['auto-dev', 'no-auto']),
          // 104: migration -> skip
          row(104, 'Migration: add col', 'SQL', ['auto-dev']),
          // 105: PR déjà ouverte -> restaure dispatched, ne relance pas opencode
          row(105, 'feat: has pr', 'Body', ['auto-dev']),
          // 106: dépend de #200 OPEN -> skip
          row(106, 'feat: blocked dag', 'depends-on: #200', ['auto-dev']),
          // 107: déjà à 3 retries -> pose needs-human, stoppe les relances
          row(107, 'feat: stuck', 'Body', ['auto-dev', 'dev-retry-1', 'dev-retry-2', 'dev-retry-3']),
          // 108: /oc en fin de ligne -> dispatch
          row(108, 'fix: crash', 'Corrige X\n\n/oc', []),
          // 109: prose sans /oc -> skip
          row(109, 'docs: note', 'Pas de `/oc` ici', []),
        ]
        writeFileSync(join(dir, 'issues.txt'), `${rows.join('\n')}\n`)
        const logPath = join(dir, 'gh.log')
        writeFileSync(logPath, '')
        const fakeGh = join(dir, 'gh')
        writeFileSync(
          fakeGh,
          `#!/usr/bin/env bash
printf '%s\\n' "\${*//$'\\n'/ }" >> "$GH_LOG"
if [ "$1" = "api" ]; then
  cat "$GH_ISSUES"
elif [ "$1" = "pr" ] && [ "$2" = "list" ]; then
  case "$*" in
    *"feat/auto-105"*) echo "555" ;;
    *) echo "" ;;
  esac
elif [ "$1" = "issue" ] && [ "$2" = "view" ]; then
  if [ "$3" = "200" ]; then echo "OPEN"; else echo "CLOSED"; fi
fi
exit 0
`,
        )
        chmodSync(fakeGh, 0o755)
        const res = spawnSync('bash', ['-eo', 'pipefail', scriptPath], {
          cwd: dir,
          encoding: 'utf8',
          timeout: 20_000,
          env: {
            ...process.env,
            PATH: `${dir}:${process.env.PATH}`,
            GITHUB_REPOSITORY: 'stxtxm/bitbrawler',
            GH_ISSUES: join(dir, 'issues.txt'),
            GH_LOG: logPath,
          },
        })
        expect(res.status, `${res.stdout}${res.stderr}`).toBe(0)
        const calls = readFileSync(logPath, 'utf8').split('\n').filter(Boolean)
        const dispatched = calls
          .map(c => /^workflow run opencode\.yml -f issue_number=(\d+) --repo stxtxm\/bitbrawler$/.exec(c))
          .filter((m): m is RegExpExecArray => m !== null)
          .map(m => m[1])
        expect(dispatched).toEqual(['101', '108'])
        expect(calls).toContain('issue edit 101 --add-label dispatched')
        expect(calls).toContain('issue edit 101 --add-label dev-retry-1')
        expect(calls.indexOf('issue edit 101 --add-label dispatched')).toBeLessThan(
          calls.indexOf('workflow run opencode.yml -f issue_number=101 --repo stxtxm/bitbrawler'),
        )
        expect(calls).toContain('issue edit 105 --add-label dispatched')
        expect(calls).toContain('issue edit 107 --add-label needs-human')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
  })
})

describe('Workflow contracts: résilience du tech-lead', () => {
  const techLead = readWorkflow('tech-lead.yml')
  const watchdog = readWorkflow('watchdog.yml')

  it('dispatche les issues créées même si l’agent échoue (incident #1676/#1677)', () => {
    const from = techLead.indexOf('- name: Dispatch OpenCode for /oc issues')
    const to = techLead.indexOf('- name: Persist tech-lead memory')
    expect(from).toBeGreaterThan(-1)
    expect(to).toBeGreaterThan(from)
    expect(techLead.slice(from, to)).toMatch(/if: always\(\) && !cancelled\(\)/)
  })

  it('persiste la mémoire tech-lead sur la branche memory', () => {
    expect(techLead).toContain('- name: Persist tech-lead memory')
    expect(techLead).toContain('git push origin HEAD:memory')
    expect(techLead).toContain('[skip ci] [CF-Pages-Skip]')
  })

  it('le sweep watchdog peut traiter plus de 3 issues par passage', () => {
    expect(watchdog).toMatch(/MAX_ISSUE_DISPATCH=([4-9]|[1-9][0-9])/)
  })
})

describe('Migration: active_xp column (#2055)', () => {
  const migrationsDir = resolve(process.cwd(), 'supabase', 'migrations')
  const migrationFile = readdirSync(migrationsDir).find(f => f.endsWith('_add_active_xp_column.md'))
  const migrationDoc = migrationFile ? readFileSync(join(migrationsDir, migrationFile), 'utf8') : ''

  it('documente la colonne active_xp avec un défaut NOT NULL ré-exécutable', () => {
    expect(migrationFile).toBeDefined()
    expect(migrationDoc).toContain('```sql')
    expect(migrationDoc).toMatch(
      /ALTER TABLE characters ADD COLUMN IF NOT EXISTS active_xp INTEGER NOT NULL DEFAULT 0;/,
    )
    expect(migrationDoc).toContain('Supabase Dashboard')
  })

  it('ne dépose aucun fichier .sql exécutable automatiquement pour active_xp', () => {
    expect(readdirSync(migrationsDir).filter(f => f.includes('active_xp') && f.endsWith('.sql'))).toEqual([])
  })

  it('le détecteur DDL du reviewer ignore le fichier .md de migration', () => {
    const addedLines = migrationDoc
      .split('\n')
      .filter(line => /^\s*ALTER TABLE/i.test(line))
      .map(line => `+${line}`)
      .join('\n')
    expect(addedLines).toContain('+ALTER TABLE characters ADD COLUMN IF NOT EXISTS active_xp')
    const diff = [
      `diff --git a/supabase/migrations/${migrationFile} b/supabase/migrations/${migrationFile}`,
      '--- /dev/null',
      `+++ b/supabase/migrations/${migrationFile}`,
      '@@ -0,0 +1,1 @@',
      addedLines,
    ].join('\n')
    const filterCmd =
      "awk '/^diff --git/{f=0} /^diff --git.*\\.(ts|tsx|sql)$/{f=1} /^diff --git.*(\\/test\\/|\\.test\\.|\\.spec\\.)/{f=0} f && /^\\+[^+]/' | grep -qiE '(ALTER TABLE|CREATE TABLE|DROP TABLE|CREATE INDEX|ALTER COLUMN)'"
    expect(spawnSync('bash', ['-c', filterCmd], { input: diff }).status).toBe(1)
  })
})
