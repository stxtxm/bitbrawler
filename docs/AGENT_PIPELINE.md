# Pipeline Agents OpenCode × GitHub Actions

> Référence du flux autonome : tech-lead → issue (`auto-dev`) → dev agent → PR → CI → reviewer (verdict IA) → **squash merge déterministe** (minor auto, major après label `human-approved`) → patch notes auto → déploiement Cloudflare.
> Toute modification des workflows DOIT mettre à jour ce document.

## Vue d'ensemble

```
┌──────────────────────────────────────────────────────────────────┐
│ 1. DÉCLENCHEMENT                                                  │
│    • Label `auto-dev` (ou `proposition`) sur l'issue             │
│      → issues:labeled/opened/edited → opencode.yml               │
│    • OU body contient /oc (ou /Oc, /OC, /oC) en fin de ligne     │
│    • Filet de secours : si un webhook est perdu/retardé,         │
│      `watchdog.yml` (1×/h) rattrape les issues `auto-dev` / `/oc`│
│      sans `dispatched` ni PR ouverte (3 relances max)            │
│    ⚠️ Issue/label POSÉ PAR UN AGENT (GITHUB_TOKEN) = event ignoré│
│       par GitHub (anti-récursion) → les agents dispatchent via   │
│       `gh workflow run opencode.yml -f issue_number=N`           │
└──────────────────────────────┬───────────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────────┐
│ 2. DEV AGENT (opencode.yml, deepseek → … → Gemini)             │
│    • Charge mémoires: dev.json + shared.json                     │
│      ↳ AUTO-COMPACTÉES avant injection (scripts/                 │
│        compact-memories.mjs, budgets shared 6KB / agent 4.5KB)   │
│    • TDD: tests d'abord, code, lint+tsc+tests+build              │
│    • Branche feat/auto-N, commit, PUSH (pas de PR directe)       │
│    • GitHub crée la PR automatiquement                           │
│    • Si commit de tête [skip ci] → re-dispatch ci.yml explicite  │
└──────────────────────────────┬───────────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────────┐
│ 3. CI (ci.yml) — lint, tsc, vitest, build                        │
└──────────────────────────────┬───────────────────────────────────┘
                               ▼
┌──────────────────────────────────────────────────────────────────┐
│ 4. REVIEWER (reviewer.yml, même chaîne de modèles)                │
│    • Verify branch integrity: checkout -f (le compactor peut     │
│      avoir dirty le tree mémoire), conflict markers, puis si     │
│      aucun check CI → gate complète locale avant merge           │
│    • PR_DIFF plafonné à 40k chars dans le prompt (ARG_MAX!)      │
│    • Reviewer → approve + merge auto si faible impact            │
│      (déclenche une correction dev au prochain tour)             │
│    • PRs créées par le bot: SKIP_APPROVAL=true (pas d'approval   │
│      approval humaine, après CI verte vérifiée à l'instant T)    │
└──────────────────────────────┬───────────────────────────────────┘
                               ▼
                    5. Cloudflare Pages deploy
```

## Mémoires d'agents — cycle de vie

| Fichier | Rôle | Budget |
|---|---|---|
| `shared.json` | known_issues one-liners, contraintes transverses | 6 KB |
| `dev.json` / `reviewer.json` / … | notes de session, limitations | 4,5 KB |

- **Auto-compaction** (`scripts/compact-memories.mjs`, alias `npm run mem:compact`)
  exécutée avant chaque injection mémoire dans `opencode.yml` et `reviewer.yml`.
- Règle : les mémoires sont des **pointeurs courts** — les détails vont dans
  AGENTS.md, docs/ et l'historique git. Sinon → `Argument list too long`
  (argv ~128 KB) et **tous les modèles échouent instantanément**.
- Le reviewer force-checkout la branche PR : le compactor dirty le workspace
  mémoire, un checkout simple aborterait sur les PR touchant ces fichiers.

## Labels — piloter le pipeline à la main (2026-12)

| Où | Label | Effet |
|---|---|---|
| Issue | `auto-dev` | lance le dev agent (`opencode.yml`, événement `issues: labeled` et `opened`/`edited`). Équivaut à une ligne `/oc`. Si un webhook est perdu ou un claim `dispatched` relâché, `watchdog.yml` rattrape toutes les heures (3 relances `dev-retry-*` max puis `needs-human`) |
| Issue | `no-auto` | opt-out : aucun scan (`tech-lead`, `opencode`, `watchdog`) ni `opencode.yml` ne la dispatche jamais |
| Issue | `migration` | SQL à exécuter par un humain dans Supabase — jamais de dev auto (même si `auto-dev` est posé) |
| PR | `auto-review` | (re)lance la revue IA + merge si minor (`reviewer.yml`, `pull_request: labeled`) |
| PR | `human-approved` | **validation humaine** d'une PR majeure → le reviewer la squash-merge |
| PR | `impact:minor` / `impact:major` | posés par le reviewer (`scripts/pr-impact.mjs`), informatifs |
| PR | `needs-human` | posé par le reviewer : PR majeure en attente, ou 3 tours de correction épuisés |

⚠️ Un label posé par un **agent** (GITHUB_TOKEN) ne déclenche aucun workflow
(anti-récursion GitHub) : les agents dispatchent explicitement
(`gh workflow run …`). Les labels sont le levier **humain**.

Le rattrapage quotidien du tech-lead traite au plus **3 issues racines** par run.
Il ignore les sous-issues `sub-issue` : seul l'orchestrateur les lance, après
validation de leurs dépendances. Cela évite de transformer un backlog en fan-out
massif et de contourner le DAG d'une campagne.

## Impact & merge (déterministe)

Avant 2026-12, le LLM reviewer décidait seul de l'impact et lançait
`gh pr merge` : avec des modèles gratuits, le résultat était aléatoire, et le
tech-lead bloquait en plus les « propositions majeures » dès l'issue (#1450 n'a
jamais été développée). Désormais :

1. **Issue** : plus aucune validation humaine. Le tech-lead dispatche les issues
   éligibles (sauf `no-auto` / `migration`) ; le rattrapage est plafonné à 3
   issues racines par run. Une proposition majeure (effort ≥ 4,
   « majeure ») reçoit `/proposal` → l'orchestrator la découpe en petites
   sous-issues.
2. **Impact de la PR** : `scripts/pr-impact.mjs` (testé par `pr-impact.test.ts`),
   exécuté **depuis master** (une PR ne peut pas modifier son propre juge).
   `major` si : `.github/workflows/`, `supabase/`, migrations/SQL, `api/`,
   `functions/`, `wrangler.toml`, `package(-lock).json`, `public/sw.js`, plus de
   15 fichiers ou 800 lignes (hors tests, `qa/*.json`, mémoires), ou label
   `impact:major`/`needs-human`/`force-major`. `empty` si la PR ne modifie
   **aucun fichier** (diff vide) : le reviewer commente, ajoute `needs-rework`,
   retire `auto-generated` et ne merge pas (l'issue liée reste ouverte). Sinon
   `minor`.
3. **Revue IA** : rend un **verdict** (commentaire « ✅ Revue IA OK » ou
   `request-changes`), ne merge jamais.
4. **Merge** (étape shell « Squash merge », testée en l'exécutant par
   `reviewer-merge.test.ts`) : CI re-vérifiée verte ∧ pas de changements demandés
   sur le commit de tête ∧ (`minor` ∨ `human-approved` ∨ review APPROVED humaine)
   → `gh pr merge --squash --delete-branch --match-head-commit <sha>`.
   - Les statuts `preflight` et `reviewer` de ses propres runs sont exclus du
     gate CI : un dispatch annulé ne doit pas bloquer la revue suivante.
   - Sujet = `squashSubject()` : conventionnel (`Proposition: X` → `feat: X`),
     suffixé `(#PR)`, **sans** `[skip ci]`/`[CF-Pages-Skip]` (sinon pas de
     déploiement prod). Corps = `Closes #issue`, impact, statut revue IA.
   - Revue IA indisponible (quota) + `minor` → merge quand même (gates
     déterministes vertes) avec un commentaire qui le signale.
   - Changements demandés → le reviewer **redispatche le dev agent** (une
     review GITHUB_TOKEN ne déclenche pas `pull_request_review`) ; au 4ᵉ tour,
     label `needs-human`.
   - Majeure sans validation → label `needs-human` + commentaire unique
     « 🧑‍⚖️ Validation humaine requise ».
5. **Déploiement** : merge sur `master` → Cloudflare Pages (prod) + patch notes.

`opencode.yml` ne merge plus rien : quand une PR existante est déjà propre, il
**dispatche le reviewer** (avant, l'étape fermait l'issue sans merger).

## Patch notes automatiques

- Au merge sur `master`, `patch-notes.yml` appelle `scripts/update-patch-notes.ts`
  qui insère une entrée en tête de `src/data/updateNotes.ts` (homepage), avec
  incrément de version : `fix:/chore:` → patch, `feat:` → minor.Le script est
  idempotent (une PR déjà présente est ignorée).
- Le commit de patch notes est poussé sur `master` **sans marqueur `[skip ci]` /
  `[CF-Pages-Skip]`** : CI puis Cloudflare Pages redéploient automatiquement la prod.

### Choisir les modèles des agents (sans modifier le code)

Les trois workflows (`opencode.yml`, `reviewer.yml`, `tech-lead.yml`) lisent des
**variables de dépôt** au lieu de slugs codés en dur :

```bash
gh variable set AGENT_MODEL_PRIMARY   --body "<slug-primaire>"
gh variable set AGENT_MODEL_SECONDARY --body "<slug-repli-1>"
gh variable set AGENT_MODEL_TERTIARY  --body "<slug-repli-2>"

# Le reviewer peut être configuré indépendamment :
gh variable set REVIEWER_MODEL_PRIMARY --body "<slug-reviewer>"

# Defaut reviewer dans reviewer.yml : opencode/iceman-free (repli opencode/hy4-flash-free).
# Les variables de depot ecrasent ces defauts sans modifier le workflow.
```

Un slug de fournisseur payant nécessite la clé correspondante : soit un secret
GitHub (`ZAI_API_KEY` via le broker OIDC uniquement pour `zai/`), soit une
variable `OPENCODE_API_KEY` **uniquement si le modèle l'exige**. Les slugs
`opencode/*-free` ne demandent aucun credential. Si une variable est absente,
la chaîne historique reste utilisée (défauts credential-less).

## Modèles

- Chaîne prioritaire (opencode.json + frontmatter `.opencode/agents/*.md` +
  tableaux `MODELS=(...)` des workflows) :
  `opencode/deepseek-v4.1-flash-free` → `opencode/glm-5.3-flash-free` →
  `opencode/nemotron-3.5-lightning-free`.
- Dernier recours : `zai/glm-4.5-flash` (Z.AI GLM-4.5-Flash, gratuit, tool-calling), obtenu
  via le **broker OIDC Cloudflare** `functions/api/agent-key.ts`
  (`/api/agent-key?provider=zai`). Les workflows demandent un jeton OIDC
  GitHub (`id-token: write`, audience `bitbrawler-agents`) ; la fonction vérifie
  la signature (JWKS GitHub) et le dépôt (`stxtxm/bitbrawler`), puis renvoie la
  clé du secret Cloudflare `ZAI_API_KEY`. Aucun secret GitHub.
  Le quota Google est distinct du bucket `opencode/*-free` partagé par IP/jour
  UTC. Si le broker/clé est indisponible, le repli est sauté avec un warning.
  (Le broker supporte aussi `provider=openrouter` → `OPENROUTER_API_KEY` et
  `provider=zai` → `ZAI_API_KEY`.)
- **Toute tentative passe par `scripts/run-agent-model.sh`** (jamais
  `timeout … opencode run`). Le watchdog lit le log en continu et coupe dès
  l'erreur fatale au lieu de laisser le CLI retenter ~2 min :
  `0` succès, `42` quota gratuit épuisé, `43` credential refusé, `44` slug
  retiré, `45` provider instable **sans progression de l'agent**, `124` budget
  dépassé. Une erreur transitoire du provider ne coupe plus la tentative tant
  que l'agent avance d'un tour (`message=loop … step=N`) : sans cette nuance,
  4 erreurs « temporarily overloaded » cumulées tuaient un run qui travaillait
  normalement (incident 2026-12-08, tech-lead Z.AI). Un test
  (`run-agent-model.test.ts`) verrouille ces codes ; `workflow-integrity.test.ts`
  interdit l'appel direct.
- Si un modèle disparaît : vérifier `opencode models | grep '^opencode/'`,
  puis `sed` global du slug, push, relancer
  `gh workflow run reviewer.yml -f pr_number=N`.
  ⚠ Symptôme d'un slug retiré : `UnknownError: Unexpected server error` en <5s
  sur TOUS les modèles du tableau de fallback (≠ timeout, ≠ 401/429).
- ⚠ **Quota gratuit par IP et par jour UTC** (incident 2026-11-01 → 04) : les
  slugs `*-free` partagent un même bucket, et les runners GitHub partagent leurs
  IP. Le bucket est donc vide avant la première requête : changer de slug ne
  sert à rien, d'où le watchdog (~3 s par slug) et le repli Z.AI.

## Incidents connus & procédures (2026-08-23)

| Incident | Cause | Fix / procédure |
|---|---|---|
| Tous les modèles échouent en <100 ms | Mémoires verbeuses → ARG_MAX | Auto-compaction (#782) |
| Reviewer exit 1 au checkout PR | Compactor dirty `.opencode/memory/dev.json`, PR touche le même fichier | `checkout -f` + re-compaction post-switch |
| Issue /oc d'un agent jamais déclenchée | Events GITHUB_TOKEN bloqués | Éditer l'issue ou dispatch manuel (sweeper retiré, non souhaité) |
| Review CHANGES_REQUESTED obsolète bloque | Review prise avant fix | `gh api -X PUT .../reviews/RID/dismissals` puis re-dispatch reviewer |
| SQL migration détectée → blocage | Guard volontaire reviewer | Issue dédiée SANS /oc, exécuter dans Supabase SQL Editor |
| idle-processor « Character not found » | Secrets serveur périmés (erreur DB avalée) | Réponse inclut `db_target`+`detail`; tester avec un ID existant |
| PR bot sans run CI | Event GITHUB_TOKEN / skip-ci | `gh workflow run ci.yml -f pr_number=N` ; runs bot = `action_required` → `POST /actions/runs/{id}/approve` |
| Agents muets, 8 min/modèle puis échec | Quota `*-free` épuisé par IP (runners partagés) | watchdog `scripts/run-agent-model.sh` + repli Z.AI/GLM via broker OIDC `/api/agent-key?provider=zai` |

## Checklist « une PR est bloquée »

1. `gh pr view N --json statusCheckRollup` — le job `check` est le seul verdict qui compte pour le merge
2. Aucun check CI ? → approuver runs `action_required` (`POST /actions/runs/{id}/approve`) puis `gh workflow run ci.yml -f pr_number=N`
3. CI verte mais CHANGES_REQUESTED ? → dismisser les reviews obsolètes puis re-dispatch reviewer
4. Reviewer échoue en <5 s sur tous les modèles ? → vérifier la taille des mémoires (`npm run mem:compact`)
