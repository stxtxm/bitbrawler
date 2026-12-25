# BITBRAWLER - Autonomous Agents Documentation

This document explains **OpenCode autonomous agents**, how they work, their responsibilities, and how to interact with them.

---

## Table of Contents

- [Agents Overview](#agents-overview)
- [Memory System](#memory-system)
- [Dev Agent](#dev-agent)
- [Refactoring Workflow](#refactoring-workflow-arena--beyond)
- [Reviewer Agent](#reviewer-agent)
- [Orchestrator Agent](#orchestrator-agent)
- [Supervisor Agent](#supervisor-agent)
- [Tech Lead Agent](#tech-lead-agent)
- [QA Tester Agent](#qa-tester-agent)
- [How to Trigger Agents](#how-to-trigger-agents)
- [Agent Communication](#agent-communication)
- [Debugging Failed Agents](#debugging-failed-agents)

---

## Agents Overview

Bitbrawler uses **6 autonomous agents** to automate development, planning, code review, supervision, analysis, and testing.

| Agent | Role | Trigger | Frequency |
|-------|------|---------|-----------|
| **dev-agent** | Implement features | Issue with `/oc` | On-demand |
| **reviewer** | Review & merge PRs | PR created | On-demand |
| **orchestrator** | Decompose complex issues | Issue with `/proposal` or `proposition` label | On-demand |
| **supervisor** | Validate campaigns, update docs | All campaign sub-issues closed | End of campaign |
| **tech-lead** | Daily analysis | Scheduled @ 21h | Daily |
| **qa-tester** | E2E tests + Shop testing | Manual / scheduled | Manual or scheduled |

---

## ⚠️ Database Safety — Règle ABSOLUE

**Aucun agent ne doit JAMAIS modifier la base de production Supabase directement.**
Toute modification de schéma (nouvelle table, colonne, contrainte) doit passer par une issue GitHub avec la requête SQL exacte, que l'humain exécutera dans **Supabase Dashboard > SQL Editor**.

### ✅ Ce que les agents DOIVENT faire
- Écrire le code TypeScript (champs optionnels `?`, valeurs par défaut, optional chaining)
- Créer une issue de migration **SANS `/oc`** avec la requête SQL prête à copier-coller
- Tester que le code fonctionne **avant** l'exécution de la migration (champs optionnels)

### ❌ Interdictions formelles
- ❌ NE JAMAIS exécuter `ALTER TABLE`, `CREATE TABLE`, `INSERT`, `UPDATE` sur la prod
- ❌ NE JAMAIS utiliser `supabase` ou un client SQL pour modifier le schéma
- ❌ NE JAMAIS fusionner une PR dont la migration n'a pas été exécutée
- ❌ NE JAMAIS inclure de migration SQL dans du code automatisé (scripts, CI/CD)

### Format obligatoire d'une issue de migration

```markdown
# Migration: [description courte]

## Changement
- Table: `characters`
- Colonne: `essence`
- Type: `INTEGER`
- Défaut: `0`
- Nullable: non

## Commande SQL
\`\`\`sql
ALTER TABLE characters ADD COLUMN IF NOT EXISTS essence INTEGER NOT NULL DEFAULT 0;
\`\`\`

## Notes
- Code déjà déployé, fonctionnel sans la migration (champs optionnels)
- Exécuter dans Supabase Dashboard > SQL Editor > New Query
- Aucun downtime nécessaire
```

---

---

## Memory System

### File: `.opencode/memory/`

### Role

**Shared and per-agent memory** to ensure agents learn from past mistakes and don't repeat them.

### Structure

```
.opencode/memory/
├── shared.json          ← Common memory: known issues, cross-agent constraints, patterns
├── dev.json             ← Dev agent's personal memory: failures, limitations, session notes
├── reviewer.json        ← Reviewer's personal memory
├── orchestrator.json    ← Orchestrator's personal memory
├── supervisor.json      ← Supervisor's personal memory
├── tech-lead.json       ← Tech lead's personal memory
└── qa-tester.json       ← QA tester's personal memory
```

### How It Works

1. **At session start**: Each agent reads its own memory + shared memory from the prompt context
2. **During work**: Agent can reference past failures and known patterns to avoid repeat bugs
3. **At session end**: If agent writes to `/tmp/agent-session-notes.json`, the workflow saves it automatically
4. **Memory is versioned** with `version` field for future migrations

### Example: Dev agent's recent failures

```json
{
  "version": 1,
  "agent": "dev",
  "known_limitations": [
    "L'API idle-processor (Pages Function) peut être indisponible → fallback local obligatoire",
    "Ne pas générer de SQL ALTER TABLE — créer une issue migration"
  ]
}
```

### When to Update Memory

- **Agent discovers a new limitation** → add to `known_limitations`
- **Agent encounters a recurring bug** → add to `known_issues` in `shared.json`
- **Agent learns a preferred pattern** → add to `preferred_patterns`

---

## Dev Agent

### File: `.opencode/agents/dev-agent.md`

### Role

**Autonomous developer**. Implements features, fixes bugs, and pushes code.

### Responsibilities

✅ **What the dev-agent does**:
1. Reads the issue description
2. Explores the codebase
3. Writes clean, tested code
4. Creates commits with clear messages
5. Runs tests to verify
6. Pushes to a feature branch
7. **Does NOT create PR** (workflow handles this)
8. **Does NOT merge code** (reviewer handles this)
9. **Does NOT create sub-issues/campaigns** (only the orchestrator plans — incident 2026-09-11)

### Key Files (Phase 3 refactor output)

Arena features live in **thin pages + hooks + props-only components**:

| Area | Files |
|------|-------|
| Arena page | `src/pages/Arena.tsx` (244 lines — refactored from 1066) |
| Arena components | `src/components/arena/` — ActionPanel, ArenaHeader, CharacterDisplay, ExperienceBar, InventoryPanel, SceneBox, SettingsPanel, StatsPanel, arenaTypes.ts |
| Arena hooks | `src/hooks/useArenaCombat.ts` (PvP/PvE/Boss orchestration), `useInventory.ts` (lootbox/equipment), `useSettings.ts` (settings/auto-mode/delete), `useArenaLevelUp.ts` |
| Forge components | `src/components/forge/` — SalvagePanel, FusionPanel, UpgradePanel, ShopPanel |
| Particle FX | `src/utils/particleSystem.ts` — pooled DOM particles used by CombatView + IdleRunnerScene |
| Mobile shell / UI | `src/styles/base/_mobile-shell.scss` (bord à bord, safe-area, bottom-sheets, transitions de mode) — **lire [docs/MOBILE_UI.md](docs/MOBILE_UI.md)** avant de toucher layout, modales, sprites ou inventaire |
| Sprite finish | `polishSprite()` dans `src/components/sprite/spritePolish.ts` (appelé par `PixelGridCanvas.tsx`) — contour + volume automatiques sur tous les sprites ; bumper `SPRITE_RENDER_REV` à chaque changement |
| Shared types | `src/components/arena/arenaTypes.ts` (view models, prop types) |

Always reuse these patterns rather than adding state back into `Arena.tsx`.

### Trigger

**Create an issue with `/oc`** in the body:

```markdown
# Implement feature X

Please add feature X to increase player engagement.

/oc
```

Or edit existing issue to add `/oc`:

```markdown
Original issue description...

/oc
```

### Workflow

```
[Issue created with /oc]
         ↓
[Dev agent reads issue]
         ↓
[Dev agent explores codebase]
         ↓
[Dev agent reads issue + comments (tech-lead data)]
         ↓
[Dev agent writes code (TDD: tests first)]
         ↓
[Dev agent runs tests: npm test]
         ↓
[Dev agent runs build: npm run build]
         ↓
[Dev agent commits + pushes]
         ↓
[GitHub Actions creates PR automatically]
         ↓
[opencode.yml re-dispatches CI explicitly if the PR head is a [skip ci] commit]
         ↓
[CI workflow runs (lint, test, build)]
         ↓
[Reviewer workflow analyzes PR]
         ↓
[Auto-merge or feedback]
```

### Example Issues

#### ✅ Good - Clear & Scoped

```markdown
# feat: Increase epic lootbox rarity from 3% to 8%

Players report that epic items are too rare.

## Solution
Update LOOTBOX_RARITY_WEIGHTS.epic in src/utils/lootboxUtils.ts
from 0.03 to 0.08

## Files to modify
- src/utils/lootboxUtils.ts
- src/config/gameRules.ts (if needed)

/oc
```

#### ✅ Good - Bug Fix

```markdown
# fix: Combat damage calculated incorrectly at low levels

At level 1-5, damage calculation returns negative values.

## Root cause
Division by zero in combatBalance.ts line 45

## Solution
Add guard clause to prevent division by zero

/oc
```

#### ❌ Bad - Too Vague

```markdown
# improve the game

/oc
```

#### ❌ Bad - Too Complex

```markdown
# Add complete guild system with leveling, warehouses, and PvP

This would require:
- New tables in DB
- New UI components
- New game mode
- New economy system

/oc
```

### Tips for Success

1. **Be specific**: Clear, detailed description helps agent understand
2. **Keep scope small**: Single feature per issue (1-2 files typically)
3. **Reference files**: Mention which files need changes
4. **Link related issues**: If fixing a reported bug, include issue reference
5. **Set context**: Explain why this change matters

---

## Refactoring Workflow (Arena & Beyond)

### Reference implementation: `Arena.tsx` (1066 → 244 lines, Phase 3)

The main arena page was refactored from a 1066-line "god component" into a **thin page
composing hooks + presentational components**. This is the canonical pattern for any new
arena feature or large-component refactor:

#### Structure

```
src/pages/Arena.tsx                  ← 244 lines: composes hooks, renders components
src/components/arena/                ← Presentational sub-components (props-only)
│   ├── ActionPanel.tsx              ← PvP/PvE/Boss fight actions
│   ├── ArenaHeader.tsx              ← Character name, level, nav buttons
│   ├── CharacterDisplay.tsx         ← Scene + XP bar + stats
│   ├── ExperienceBar.tsx            ← XP bar + gain popup + max level
│   ├── InventoryPanel.tsx           ← Inventory modal (incl. Shop tab)
│   ├── SceneBox.tsx                 ← PvE idle runner vs PvP avatar
│   ├── SettingsPanel.tsx            ← Settings modal (auto-mode, delete, logs, medals)
│   ├── StatsPanel.tsx               ← Stat grid + HP + efficiency
│   └── arenaTypes.ts                ← Shared arena types (view models, prop types)
src/hooks/
│   ├── useArenaCombat.ts            ← Combat orchestration: mode, matchmaking, boss/PvE
│   ├── useInventory.ts              ← Inventory/lootbox/equipment state + handlers
│   ├── useSettings.ts               ← Settings modal, auto-mode, delete, history, medals
│   └── useArenaLevelUp.ts           ← Level-up FX + stat allocation flow
src/utils/particleSystem.ts          ← Pooled DOM particle effects (CombatView, IdleRunnerScene)
```

#### Rules for refactoring

1. **State lives in hooks**: Extract all `useState`/`useCallback`/`useMemo` into a dedicated
   hook (`useInventory.ts`, `useSettings.ts`, `useArenaCombat.ts`). The page stays declarative.
2. **Components are props-only**: Presentational components receive props/view models and call
   back via handlers (`onEquip`, `onClose`, `onToggleAutoMode`, ...). No direct context access
   inside sub-components — keep them reusable and testable.
3. **Shared types in `arenaTypes.ts`**: View models (`ArenaIdleViewModel`, `ArenaStatOption`,
   `InventoryStatEntry`) and prop interfaces live in a single shared types file.
4. **Follow the Shop/Salvage/Fusion/Upgrade precedent**: `src/components/forge/` (SalvagePanel,
   FusionPanel, UpgradePanel, ShopPanel) uses the same hook + props pattern via `useGame()`.
5. **Every extracted component needs a test**: New sub-components/hooks get unit tests
   (`src/test/components/arena-components.test.tsx`, `src/test/unit/useArenaCombat.test.ts`, ...).
6. **Keep `Arena.tsx` thin**: target ≤ ~300 lines; if a feature adds more, extract further.

#### Memory note

When working on arena features, read `.opencode/memory/dev.json` + `shared.json` first — the
dev agent has documented past refactoring failures and preferred patterns there.

---

## Reviewer Agent

### File: `.opencode/agents/reviewer.md`

### Role

**Autonomous code reviewer**. Reviews PRs, approves if good, requests changes if issues.

### Responsibilities

✅ **What the reviewer does**:
1. Waits for CI checks to pass
2. Reads the PR title, description, and diff
3. Checks code quality, security, tests
4. **Rend un verdict** (commentaire OK ou request-changes) — il ne merge plus lui-même : le workflow squash-merge les PR `minor` et attend le label `human-approved` pour les `major` (`scripts/pr-impact.mjs`, voir [docs/AGENT_PIPELINE.md § Impact & merge](docs/AGENT_PIPELINE.md))
5. **Requests changes** if issues found
6. **Never merges** if CI is red

### Review Checklist

The reviewer checks:

1. **Tests** 🔴 (critical)
   - Do new tests exist?
   - Do all tests pass?
   - Is coverage adequate?

2. **TypeScript** 🔴 (critical)
   - No `any` types?
   - All functions typed?
   - No type errors?

3. **Conventions** 🟠
   - Follows project style?
   - Clean imports?
   - No duplication?

4. **Performance** 🟠
   - No N+1 queries?
   - No unnecessary renders?
   - No memory leaks?

5. **Security** 🔴 (critical)
   - No secrets exposed?
   - No SQL injection?
   - No XSS vulnerabilities?

6. **Scope** 🟠
   - Does it solve the issue?
   - No unnecessary changes?

### Approval Criteria

✅ **Reviewer approves & merges if**:
- CI all green ✅
- All tests pass ✅
- No TypeScript errors ✅
- Code is clean & follows conventions ✅
- No security issues ✅

❌ **Reviewer requests changes if**:
- CI is failing ❌
- Tests are failing ❌
- TypeScript errors ❌
- Duplicated code ❌
- Security concerns ❌

### Example Actions

#### ✅ Auto-Merge

```
✓ CI Passed (lint, test, build)
✓ Tests: 1482/1482 passed
✓ No TypeScript errors
✓ Code follows conventions
✓ No security issues

→ APPROVED & MERGED ✅
```

#### ❌ Request Changes

```
✗ Issue: New feature missing tests
✗ Issue: Duplicated code in combatUtils.ts
✗ Issue: Uses `any` type on line 45

→ REQUESTED CHANGES ❌

Please fix these issues and push again.
```

---

## Orchestrator Agent

### File: `.opencode/agents/orchestrator.md`

### Role

**Autonomous campaign planner**. Analyzes complex issues, decomposes them into ordered sub-issues, creates dependency graphs (DAG), and tracks progress.

### Trigger

Use `/proposal` in issue body or add the `proposition` label:

```markdown
# Proposition: Add Daily Challenge System

Add daily quests to increase engagement...

/proposal
```

Complex issues with keywords like `Phase`, `Effort: 4+` also trigger the orchestrator automatically.

### Workflow

```
[Issue with /proposal or proposition label]
         ↓
[Orchestrator reads issue + memory]
         ↓
[If campaign already exists → track progress, dispatch ready sub-issues]
         ↓
[If NEW → analyze scope, create dependency graph (DAG)]
         ↓
[Create sub-issues with depends-on: #N and /oc]
         ↓
[Label each: campaign-PARENT_NUMBER + sub-issue]
         ↓
[Post plan to parent issue]
         ↓
[Dispatch Level 0 sub-issues → each triggers dev-agent]
```

### Dependency Graph

```mermaid
graph TD
    A[Sub-issue 1: DB schema] --> B[Sub-issue 2: Core logic]
    A --> C[Sub-issue 3: API types]
    B --> D[Sub-issue 4: Service layer]
    C --> D
    D --> E[Sub-issue 5: UI]
```

### Sub-issue Format

```markdown
## Description
Brief description of this specific sub-task

## Dependencies
depends-on: #PARENT

/oc
```

> **Anti-duplication (incident 2026-09-11 : #940 planifiée 4×, #950 5×, ~200 runs, rate limit, PRs/issues doublons).**
> L'orchestrator ne recrée JAMAIS de sous-issues si `campaign-N` en a déjà (ouvertes ou fermées) —
> sauf label `force-replan` sur le parent. Le dev-agent ne crée JAMAIS d'issues.
> Le dispatch est dédupliqué via le label `dispatched` (claim avant envoi).
> Le trigger `/oc` exige des délimiteurs (pas de match dans "pas de /oc").

---

## Supervisor Agent

### File: `.opencode/agents/supervisor.md`

### Role

**Campaign validator**. Triggered when all sub-issues of a campaign are merged. Validates integration, updates patch notes, and creates a documentation PR.

### Responsibilities

✅ **What the supervisor does**:
1. Verifies all sub-issues (label `campaign-N`) are closed
2. Fetches merged PR info for each sub-issue
3. Runs `npm run lint && npm test && npm run build`
4. Updates `src/data/updateNotes.ts` with new version
5. Updates `README.md` if needed
6. **Creates a PR** `docs/campaign-N` (never pushes to master directly)
7. Posts a summary report on the parent issue
8. Closes the parent issue

### Key Change from Original Design

The supervisor **no longer pushes directly to master**. Instead, it creates a PR from branch `docs/campaign-N`, which goes through the normal reviewer workflow.

---

## Tech Lead Agent

### File: `.opencode/agents/tech-lead.md`

### Role

**Autonomous tech lead**. Daily analysis, creates strategic issues, ensures code health.

### Responsibilities

✅ **What the tech-lead does**:
1. Analyzes QA gameplay stats (`qa/stats.json`)
2. Reviews recent commits
3. Identifies bugs & imbalances
4. Creates GitHub issues for problems
5. Decides: auto-implement or human validation
6. Dispatches dev-agent for `/oc` issues

### Daily Schedule

**Runs daily at 21h (Paris time)**:

```
21:00 → Read QA stats
21:05 → Analyze HP growth, loot rarity, win rates
21:10 → Review recent commits
21:15 → Identify issues & improvements
21:20 → Create GitHub issues
21:25 → Dispatch dev-agent for auto-implement issues
21:30 → Done
```

### Issue Creation Logic

#### 🔴 Critical Bugs (with `/oc` for auto-implement)

```markdown
# fix: HP calculation returns 0 at level 10+

Players report that max HP is 0 at level 10+.
This is a blocker for game progression.

/oc
```

#### 🟠 Balance Adjustments (with `/oc` for auto-implement)

```markdown
# chore: Adjust epic lootbox rate 3% → 8%

QA data shows epic drops too rare.
Boosting engagement for high-level players.

## Change
src/utils/lootboxUtils.ts
LOOTBOX_RARITY_WEIGHTS.epic: 0.03 → 0.08

/oc
```

#### 💡 Major Features (`/proposal` → orchestrator ; la validation humaine se fait sur la PR majeure, plus sur l'issue)

```markdown
# Proposition: Daily Challenge System

Add daily quests to increase engagement:
- Defeat 10 bots
- Survive 5 minutes
- Collect 5 rare items

This requires:
- New DB tables
- New UI screens
- New game mode

Effort: 4

/proposal
```

### QA Stats Analysis

The tech-lead analyzes:

```json
{
  "hp_growth": {
    "level_5": 35,
    "level_10": 45,
    "level_20": 85,
    "trend": "healthy"
  },
  "loot_rarity": {
    "common": 85,
    "rare": 12,
    "epic": 3,
    "recommendation": "increase epic to 8%"
  },
  "win_rate": {
    "last_3": 52,
    "last_5": 50,
    "trend": "stable"
  },
  "pve_analysis": {
    "total_fights": 8,
    "win_rate": 0.75,
    "avg_xp_per_fight": 108,
    "monsters_faced": { "GOBLIN": 3, "OGRE": 3, "WRAITH": 2 }
  },
  "equipment": {
    "runs_with_data": 4,
    "unique_items": 3
  },
  "streak": {
    "avg_initial": 2.5,
    "avg_final": 3.0
  }
}
```

### Essence idle Analysis

Source de vérité : `scripts/analyze-qa-stats.ts` → constante `IDLE_ESSENCE_HIGH_PER_RUN = 15`. Une moyenne `avg_idle_essence_gained` **strictement supérieure à 15 💎/run** déclenche la suggestion `High idle essence gain`. Le seuil n'est évalué que si `runs_with_flow_data >= 3` : en dessous, aucune conclusion idle n'est possible.

**Protocole de décision balance** (dans cet ordre) :

1. **Fenêtre récente uniquement** : lire `avg_idle_essence_gained` de la fenêtre QA récente, jamais d'un cumul historique — les ères pré-fix faussent la moyenne (#730).
2. **Isoler la source** : si `avg_salvage_gained > 30`, l'excès vient du salvage → ne pas toucher à l'idle. Le signal idle ne vaut que si `avg_idle_essence_gained > IDLE_ESSENCE_HIGH_PER_RUN` et que le flux salvage reste sous son propre seuil.
3. **Vérifier l'existant** : chercher une issue idle/essence ouverte avant d'en créer une (pas de doublons).
4. **Un seul levier par issue** : créer une issue balance avec `/oc` ciblant `src/config/idleConfig.ts`. Ajuster d'abord `IDLE_CONFIG.ESSENCE.BASE_RATE` (gain linéaire par run), puis `LEVEL_SCALE` (effet croissant avec le niveau) seulement si l'excès augmente avec le niveau. Lire les valeurs courantes dans `src/config/idleConfig.ts` — ne pas les figer ici, le message de suggestion imprime déjà `BASE_RATE` et `LEVEL_SCALE` en vigueur.
5. **Re-mesurer avant de re-toucher** : attendre les runs QA suivants (signal `runs_with_flow_data >= 3`) avant un second ajustement ; ne jamais modifier `BASE_RATE` et `LEVEL_SCALE` dans la même issue.
6. **Miroir serveur** : toute modification de `IDLE_CONFIG.ESSENCE` doit être répercutée dans `api/idle-processor` (`SELECT_COLUMNS` + `calculateIdleEssence`), sinon le gain client et le gain serveur divergent.

### Shop Analysis

Source de vérité : `qa/analysis-latest.json` (`shop.real` = achats OBSERVÉS, `shop.simulated` = affordabilité en repli). Les budgets de cohorte vivent dans `qa/qa-bot.config.js`.

**Cohortes QA (#1230)** : `shop.real.cohorts[]` ventile taux, budget et runs bridés par profil.

| Cohorte | Niveaux | Budget par offre |
|---|---|---|
| `QA-FRESH` | 1-5 | 50 💎 |
| `QA-MID` | 15-25 | 40 💎 |
| `QA-END` | 30+ | 60 💎 |

Les bandes de niveau sont celles de la flotte QA (`fleet` dans `qa/qa-bot.config.js`), source de vérité de `resolveShopCohort`. Les budgets ne sont pas croissants : ils sont choisis pour croiser des paliers de prix différents (30 / 50 / 58 / 88 💎) par cohorte.

Ces budgets représentent l'essence qu'un joueur de ce stade peut consacrer à **une** offre, pas la thésaurisation du bot. Un budget doit rester **inférieur** au prix de l'offre la plus chère (88 💎), sinon le plafond ne mord jamais et le taux d'achat ne mesure plus le prix (#1308/#1310).

**Arbre de décision par cohorte** (dans cet ordre) :

1. `budget_limited_runs > 0` sur une cohorte → **c'est le signal prix** : l'offre était abordable mais au-dessus du budget du profil, donc le shop est hors de portée à ce stade. Lire `shop.real.cohorts` avant d'agir sur le taux agrégé.
2. `unaffordable` dominant + `budget_limited_runs: 0` → problème de **dotation d'essence** (#1318/#1301), pas de prix.
3. Taux **saturé (> 60 %) avec 0 `budget_limited`** partout → le budget ne mord pas (budget ≥ prix de l'offre cheap) : ajuster le budget de la cohorte avant tout verdict prix.
4. Taux **agrégé** (incluant `unsegmented`) = **indicatif uniquement**, jamais un déclencheur de décision prix.

`unsegmented` = runs antérieurs au 19/10/2026 sans cohorte : à ignorer pour le raisonnement par profil.

---

## QA Tester Agent

### File: `.opencode/agents/qa-tester.md`

### Role

**Autonomous QA tester**. Runs E2E tests on live site, collects gameplay stats.

### Responsibilities

✅ **What the QA tester does**:
1. Navigates to bitbrawler.pages.dev
2. Creates/loads QA character
3. Performs **3 PvP fights + 2 PvE fights** (mixed run)
4. Captures equipment, streak, and initial/final stats
5. Claims daily lootbox
6. Tests forge system (salvage, fusion, upgrade)
7. Tests **Shop** (8-Bit Emporium) — navigates to Shop tab, reads 3 offers, attempts to buy cheapest
8. Collects enriched gameplay stats (fight_type, monster_name, pve_data, shop purchases)
9. Saves stats to `qa/stats.json`
10. Commits stats to repo

### Stats Collected

```json
{
  "timestamp": "2026-06-18T20:00:00Z",
  "character": { "max_hp": 164, "level": 5, "total_xp": 850 },
  "fights": [
    { "result": "victory", "xp": 135, "fight_duration_ms": 4200, "fight_type": "pvp" },
    { "result": "victory", "xp": 108, "fight_duration_ms": 5100, "fight_type": "pve", "monster_name": "GOBLIN" }
  ],
  "pve_data": { "fights": 2, "wins": 2, "xp_total": 216, "monsters_faced": ["GOBLIN", "OGRE"] },
  "loot": { "common": 3, "rare": 1, "epic": 0 },
  "initial_equipment": [{ "slot": "⚔️", "name": "Iron Sword" }],
  "initial_streak": 2,
  "final_streak": 3,
  "errors": 0
}
```

### Trigger

**Manual trigger**:
```bash
gh workflow run qa-tester.yml
```

**Or scheduled** (configured via external cron service)

### What's Tested

- ✅ Character creation works
- ✅ Fight system works (can attack, take damage)
- ✅ Leveling works (XP gain, level ups)
- ✅ Lootbox system works (can claim, get items)
- ✅ No crashes or errors
- ✅ Stats are collected correctly
- ✅ **Cohortes QA v2 (#1230)** — profil de dépense résolu au début du run depuis le
  niveau (`QA-FRESH` 1-5 / `QA-MID` 6-21 / `QA-END` 22+, budgets 50/40/60 💎 dans
  `qa/qa-bot.config.js`) ; `shop_data.budget_limited` = offre abordable mais refusée
  car au-dessus du budget du profil → le signal prix qui remplace le taux saturé du
  persistant thésauriseur (voir #1230)
- ✅ **Télémétrie joueur (#1230 partie 2)** — événements anonymes (session, level-up,
  lootbox, achat, boss, mur), opt-out dans SETTINGS, rapport D1/D7 via
  `npm run telemetry:report` ; table + SQL dans `docs/TELEMETRY.md`

### Data Usage

Stats are used by **tech-lead** for:
- Balance analysis
- Player progression trends
- Identifying bugs
- Optimizing game constants

---

## How to Trigger Agents

### Pilotage par labels (2026-12)

- Issue + label **`auto-dev`** → dev agent. **`no-auto`** / **`migration`** → jamais de dev auto.
- PR + label **`auto-review`** → revue + merge si minor. PR majeure + **`human-approved`** → merge.
- La validation humaine n'existe **que** sur les PR majeures (label `needs-human` posé par le reviewer).
- Détails : [docs/AGENT_PIPELINE.md § Labels](docs/AGENT_PIPELINE.md).

### Trigger Dev Agent (Auto-Implement)

**Option 1**: Create new issue with `/oc` (case-insensitive)
```bash
# Via GitHub UI: Create issue with /oc, /Oc, /OC, or /oC in body
```

**Option 2**: Edit existing issue to add `/oc`
```bash
# Via GitHub UI: Edit issue, add /oc
```

**Option 3**: Manual trigger
```bash
gh workflow run opencode.yml -f issue_number=42
```

### Trigger Orchestrator Agent

**Option 1**: Create new issue with `/proposal`
```bash
# Via GitHub UI: Create issue with /proposal in body
```

**Option 2**: Add `proposition` label to issue

**Option 3**: Use keywords `Phase` or `Effort: 4+` in title/body

### Trigger Reviewer Agent

Automatic when PR is created.

Manual trigger:
```bash
gh workflow run reviewer.yml -f pr_number=123
```

### Trigger Supervisor Agent

Automatic when all sub-issues of a campaign are closed (label `campaign-N`).

### Trigger Tech Lead Agent

Automatic daily at 21h (Paris time).

Manual trigger:
```bash
gh workflow run tech-lead.yml
```

### Trigger QA Tester

Manual trigger:
```bash
gh workflow run qa-tester.yml
```

---

## Agent Communication

### Understanding Agent Output

Each agent logs progress to GitHub Actions:

#### Dev Agent Logs

```
✓ Issue #42 resolved
✓ Creating branch feat/auto-42
✓ Exploring codebase...
✓ Running npm test
  ✓ 1482 tests passed
✓ Running npm run build
  ✓ Build successful
✓ Pushing to feat/auto-42
✓ PR #123 created automatically
```

#### Reviewer Agent Logs

```
✓ PR #123 detected
✓ Waiting for CI checks...
✓ CI passed (lint, test, build)
✓ Analyzing code quality
  ✓ No TypeScript errors
  ✓ Tests comprehensive
  ✓ No security issues
✓ APPROVED & MERGED
✓ Branch deleted
```

#### Tech Lead Agent Logs

```
✓ QA stats found (qa/stats.json)
✓ Analyzing gameplay data
  ℹ HP growth: healthy
  ℹ Loot rarity: could boost epic
  ⚠ Win rate trending down 5%
✓ Creating issue: Boost epic lootbox rate
✓ Triggering dev-agent for auto-implement
```

### Viewing Agent Logs

```bash
# List recent runs
gh run list --limit 10

# View specific run
gh run view <RUN_ID> --log

# Example
gh run view 26414736618 --log
```

Or visit: https://github.com/stxtxm/bitbrawler/actions

---

## Debugging Failed Agents

### Dev Agent Failed

**Check**:
1. Is the PR head commit a `[skip ci]` marker (`chore: update dev memory [skip ci]`)?
   - GitHub ignores `pull_request` triggers when the head commit has a skip marker → no CI → no reviewer dispatch.
   - Fix: opencode.yml now re-dispatches CI explicitly on the PR branch. If a PR is still stuck, re-dispatch manually : `gh workflow run ci.yml --ref <branche-de-la-PR> -f pr_number=<N> --repo stxtxm/bitbrawler` (CI pass → reviewer → merge auto si faible impact, sinon merge manuel).
   - ⚠️ Toujours passer `--ref <branche-de-la-PR>`. Sans lui le run part de master : le job compile master, affiche « success », et c'est ce verdict qui est présenté comme le check de la PR (incident #1179, run 39067317103). Depuis ce correctif `ci.yml` force `refs/pull/<N>/head` quand `pr_number` est fourni, donc le code validé est le bon — mais les checks restent rattachés au SHA du run, pas à la PR : sans `--ref`, le reviewer ne verra aucun check et rejouera la gate complète lui-même (plus lent, tout aussi sûr).
   - Note: when a PR has no CI checks at all, the reviewer itself runs the full gate (lint, tsc, tests, build) before merging — it never merges untested code.
   - Note 2: un run `pull_request` peut rester coincé en `action_required` (aucun job) sur une PR de bot — GitHub retient le déclenchement. `gh pr checks <N>` renvoie alors « no checks reported » : c'est le cas prévu par la note ci-dessus, la gate locale du reviewer prend le relais.
2. Is the issue description clear?
3. Is the scope reasonable (1-2 files)?
4. Any typos in `/oc` command?

**Fix**:
1. Edit issue with clearer description
2. Add `/oc` again to trigger
3. Check logs for errors

### Filets de sécurité automatiques (watchdog, 2026-10-18)

Deux rattrapages existent désormais dans `watchdog.yml` (cron horaire — GitHub peut retarder
les crons, compter ~3-4 h dans les faits) : plus besoin d'intervenir à la main.

1. **PR de bot sans aucun check** — le run `pull_request` est retenu par GitHub
   (`action_required`, **zéro job**), donc aucun check n'est jamais attaché et ni la CI ni
   le reviewer ne partent. À partir de **30 min**, le watchdog dispatche le **reviewer**
   (qui exécute sa propre gate), au lieu d'un redispatch CI qui n'attache rien non plus.
   Anti-tempête : une PR dont le commit de tête porte déjà un verdict
   `APPROVED`/`CHANGES_REQUESTED` (hors `DISMISSED`) n'est jamais rejugée — un push réarme.
2. **Campagne terminée mais parent ouvert** — quand la dernière sous-issue est mergée par
   une voie qui ne passe pas par le check campagne de `reviewer.yml`, le parent restait
   ouvert indéfiniment (#1201 : 9/9 fermées). Le watchdog détecte « 0 sous-issue ouverte +
   parent ouvert + aucune PR `docs/campaign-N` » et dispatche le **supervisor**
   (`mode=supervisor`), avec claim `supervisor-dispatched` sur le parent, réarmé si le run
   meurt sans livrer sa PR docs.
3. **Prod figée (bundle plus vieux que master)** — `scripts/check-deploy-freshness.ts`
   compare deux marqueurs du bundle live (`SPRITE_RENDER_REV` + les prix `SHOP_OFFERS`,
   des littéraux qui survivent à la minification) à ceux de master. Le watchdog ouvre le
   ticket `deploy-stale` s'ils manquent, le ferme quand la prod rattrape, et ne crée jamais
   de doublon. Un run **rouge** de ce step = site injoignable, pas prod stale (le ticket
   est le signal, le step sort 0 en mode `--issue`).
   ⚠️ L'app est **code-split** : la sonde scanne le bundle d'entrée **et les chunks qu'il
   référence** (`assets/SpriteCanvas-*.js` porte `SPRITE_RENDER_REV` et le flip PvP du
   combat). Le 19/10, une sonde limitée à l'entrée a déclaré « stale » une prod qui
   servait pourtant le fix PvP et les nouveaux prix.

⚠️ Un run `pull_request` en `failure` **avec 0 job** (fréquent sur les PRs de bot) est du
bruit : aucun check n'en résulte, ce n'est pas un échec de build. Ne pas le confondre avec
une vraie CI rouge — `gh run view <id> --json jobs` renvoie `[]`.

### Reviewer Agent Failed

**Check**:
1. Did CI pass first?
2. Are there any test failures?
3. Any security warnings?

**Fix**:
1. Fix issues in PR
2. Push fix
3. Reviewer will retry automatically

### Tech Lead Agent Failed

**Check**:
1. Is `qa/stats.json` present?
2. Are there recent commits?

**Fix**:
1. Run QA tester first: `gh workflow run qa-tester.yml`
2. Manually trigger tech-lead: `gh workflow run tech-lead.yml`

### QA Tester Failed

**Check**:
1. Is live site up? (bitbrawler.pages.dev)
2. Network issue?
3. Playwright crash?

**Fix**:
1. Wait a minute, retry
2. Check site status
3. Manually run again

---

## Tips for Working with Agents

### Best Practices

1. **Be specific** → Clear issues → Better implementations
2. **Keep scope small** → Easier to review → Faster merge
3. **Use keywords** → `/oc` triggers agent automatically
4. **Test before requesting** → Run locally first
5. **Read feedback** → Agent provides clear explanations

### Common Patterns

**Quick fix**:
```markdown
# fix: Typo in combat text

/oc
```

**Feature implementation**:
```markdown
# feat: Add new item rarity

Add "legendary" rarity between epic and ordinary.

Files: src/data/itemAssets.ts, src/config/gameRules.ts

/oc
```

**Balance adjustment**:
```markdown
# chore: Boost XP gains for level 20+

Players report slow progression at high levels.

Increase XP multiplier from 1.0 to 1.2 for level 20+.

/oc
```

---

## Questions?

- **Agent not responding?** → Check GitHub Actions logs
- **PR not merging?** → Reviewer might have feedback
- **QA stats not appearing?** → Run QA tester manually
- **Need more help?** → Check [WORKFLOWS.md](WORKFLOWS.md)

---

## Agent Responsibilities Summary

```
┌─────────────────────────────────────────────┐
│         HUMAN DEVELOPER                      │
│  - Creates issues with /oc                   │
│  - Reviews PRs & provides feedback           │
│  - Decides major architecture changes       │
└────────────────┬────────────────────────────┘
                 │
                 ▼
     ┌───────────────────────┐
     │   Dev Agent           │
     │  - Implements code    │
     │  - Runs tests         │
     │  - Creates commits    │
     └───────────────────────┘
                 │
                 ▼
     ┌───────────────────────┐
     │  Reviewer Agent       │
     │  - Reviews code       │
     │  - Checks quality     │
     │  - Approve / change  │
     └───────────────────────┘
                 │
                 ▼
     ┌───────────────────────┐
     │  Tech Lead Agent      │
     │  - Daily analysis     │
     │  - Creates issues     │
     │  - Dispatches agents  │
     └───────────────────────┘
                 │
                 ▼
     ┌───────────────────────┐
     │  QA Tester Agent      │
     │  - E2E tests          │
     │  - Collects stats     │
     │  - Detects bugs       │
     └───────────────────────┘
```

---

## 📱 UI mobile — référence

Voir **[docs/MOBILE_UI.md](docs/MOBILE_UI.md)** : coque PWA bord à bord (fin des bordures noires
Pixel 9A), couleur système unique (`$app-bg` = manifest = meta theme-color), bottom-sheets,
préchargement des pages, transitions de mode sans remontage, finition des sprites, overlay
d'équipement « Loadout v2 ». Garde-fous : `mobile-shell.test.ts`, `sprite-polish.test.ts`.

## 🤖 Pipeline Agents — référence complète

Voir **[docs/AGENT_PIPELINE.md](docs/AGENT_PIPELINE.md)** : flow issue→dev→CI→reviewer→merge, cycle de vie des mémoires (auto-compaction), modèles, incidents & procédures.

## 🔧 Infra Runbook — Supabase & déploiement (mis à jour 2026-10-11)

### Hébergement
**Cloudflare Pages** depuis le 2026-10-16 — https://bitbrawler.pages.dev
Quota : 20 000 min de build/mois + bande passante illimitée, sans carte bancaire.
Raison du move : le quota Netlify Hobby (300 min/mois) était épuisé par les commits
de bots et les previews de PR.

⚠️ **`nodejs_compat` est obligatoire.** Le cœur idle lit `process.env` ; sans le
flag, le runtime Workers n'a pas de `process` et la fonction meurt avec un
`error code: 1101` opaque. Guard dans `api/runIdleProcessor.ts` pour transformer
ce 1101 en message lisible.

⚠️ `[skip ci]` **et** `[CF-Pages-Skip]` dans le message des commits de bots :
Cloudflare Pages saute le déploiement si l'un des deux apparaît (doc GitHub
integration). Sans ça, ~24 commits/jour = un build de prod par heure.

Où les mettre — et surtout où ne PAS les mettre :
- ✅ commits de **bookkeeping** qui ne déploient rien : stats QA, mémoire des
  agents (branche `memory`). Ils portent `[skip ci] [CF-Pages-Skip]`.
- ⛔ **jamais** sur un commit de **branche de PR**. Un squash merge recopie les
  messages des commits dans le **corps** du commit poussé sur `master`, et
  Cloudflare saute alors le déploiement de **production** au merge. Les commits
  `feat: auto-implement #N` et `docs: … campaign #N` restent donc sans marqueur
  (gardé par `workflow-integrity.test.ts`).
- Pour supprimer les previews de façon globale et définitive : Cloudflare
  Dashboard → Pages → projet → Settings → Builds & deployments → désactiver
  les *automatic preview deployments*. Aucun marqueur de commit ne peut faire
  mieux.

### Comptes/projets
| Projet | Rôle | Statut |
|---|---|---|
| `bhbpvbfvuayafygdrbgb` | **BASE DE RÉFÉRENCE** (prod + scripts) | décidée le 2026-10-11 |
| `gunuqjythwgbdbuyshoh` | Revert d'urgence (1 copier-coller dans `.env.example`) | ne plus utilisé en prod |

⚠️ Décision du 2026-10-11 : les migrations d'hébergement successives ont mis en évidence le
split entre les deux comptes, et la base de référence est alignée sur la cible de
déploiement. **Conséquence à surveiller** : le fallback codé en dur dans
`src/config/supabase.ts` ne se déclenche que si `VITE_SUPABASE_URL` manque au
build — et dans ce cas **toute l'app bascule en silence sur l'autre base**. Après
tout changement d'hébergeur ou de build, vérifier le sous-domaine réellement
embarqué dans le bundle :
```bash
curl -s https://<site>/ | grep -o 'assets/index-[A-Za-z0-9_-]*\.js'   # puis
curl -s https://<site>/<bundle> | grep -o '[a-z]*\.supabase\.co' | sort -u
```

⚠️ Le quota egress free tier est **par compte/organisation** — un 2e projet sur le même compte ne reset rien.

### Checklist de switch complète (les 8 points, sinon bugs silencieux)
1. SQL bootstrap sur le nouveau projet (`characters`, `maintenance`, `server_time` + indexes + policies RLS anon). **`essence` = `double precision`** (gains fractionnaires — INTEGER rejetait l'UPDATE entier en 22P02)
2. Cloudflare Pages : `Settings → Environment variables` (**Production**) — secrets **chiffrés** pour `SUPABASE_SERVICE_ROLE_KEY`. Script : `./scripts/cf-env-setup.sh` (lit `.env`, n'affiche jamais les valeurs). Variables build : `VITE_*` + `VITE_VAPID_PUBLIC_KEY` : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (client) **ET** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (fonctions serveur `/api/idle-processor`)
3. GitHub Secrets : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
4. `.env` local : bloc ACTIF mis à jour (LEGACY commenté pour revert)
5. **Redéployer après tout ajout de secret** : `npm run build && npx wrangler pages deploy dist --project-name bitbrawler`. Un secret ajouté sans redéploiement n'est pas visible de la fonction
6. Test end-to-end : créer un perso → vérifier ligne en DB
7. Test idle API : `POST /api/idle-processor {"character_id":"<id existant>"}` → doit renvoyer `{fights:...}`, jamais `Character not found`/`Invalid API key`
8. Cron-job.org : l'URL **est** à changer (`bitbrawler.netlify.app` → `bitbrawler.pages.dev`), le path `/api/idle-processor` est identique par construction

### Pièges rencontrés — pièges **historiques** d'hébergement, à ne pas reproduire
> Conservés parce qu'ils expliquent des décisions actuelles. Le § ci-dessus
> décrit l'état courant. Voir aussi memory/shared.json known_issues.
- **404 "Character not found" sur un perso EXISTANT** = vars serveur périmées (erreur DB avalée). Depuis #754 la réponse inclut `db_target` + `detail` — toujours tester avec un ID réel
- **"Invalid API key"** = `SERVICE_ROLE_KEY` périmée/fausse dans les variables serveur (collée avec un espace ou des quotes ; copier depuis le Dashboard Supabase)
- **"Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY"** = la variable n'existe pas sur le site. Depuis le 2026-10-11 l'erreur nomme la variable manquante (`missing_env`) au lieu d'un message ambigu — ne plus tâtonner, lire le `detail`
- **502 `res.writeHead is not a function`** = la fonction a été écrite comme un handler Node `http` alors que le runtime attend le **standard Web** (`Request` → `Response`) : il faut un shim. C'est exactement ce qui a cassé l'idle le 2026-10-09, masqué par le cast TypeScript `as (req: IncomingMessage, …)`
- **`402 DEPLOYMENT_DISABLED`** = projet désactivé au niveau du compte (quota/moyen de paiement). Aucun code ne contourne ; c'est ce qui a déclenché les migrations d'hébergement de 2026-10-11
- **`error code: 1101` sur Cloudflare Pages** = exception non capturée dans la Function. Deux causes vites rencontrées : (1) `process` inexistant sans `compatibility_flags = ["nodejs_compat"]` dans `wrangler.toml` ; (2) secret absent. Tester avec `curl -X POST .../api/idle-processor` — la réponse JSON details la cause
- **`wrangler deploy` vs `wrangler pages deploy`** = deux produits differents. `wrangler deploy` sans point d'entree Worker genere un Worker **"Hello world"** ; seule la forme `pages deploy dist` publie le site + les Functions
- **SW v6 servait de vieux bundles post-deploy** → v7 network-first JS/CSS. Après deploy majeur : hard refresh une fois
- **Reviews CHANGES_REQUESTED obsolètes** bloquent les merges : dismisser via `gh api -X PUT repos/.../pulls/N/reviews/RID/dismissals -f message=...` puis relancer `reviewer.yml -f pr_number=N`
- **Modèles agents** : chaîne de repli `opencode/deepseek-v4.1-flash-free` → `opencode/glm-5.3-flash-free` → `opencode/nemotron-3.5-lightning-free` (opencode.json, `.opencode/agents/*.md` frontmatter, tableaux `MODELS=(...)` des workflows), puis **dernier recours `zai/glm-4.5-flash`** (Z.AI GLM, gratuit, tool-calling, pas de Google) via le broker OIDC Cloudflare `/api/agent-key?provider=zai` (clé `ZAI_API_KEY` stockée côté Cloudflare, aucun secret GitHub). **Toute tentative passe par `scripts/run-agent-model.sh`** (jamais `timeout … opencode run`) : le watchdog coupe en ~3 s sur erreur fatale — codes `42` quota, `43` auth, `44` slug retiré, `45` provider instable **sans progression** (4 erreurs consécutives sans nouveau tour d'agent : une erreur transitoire pendant que l'agent avance ne coupe plus la tentative — incident 2026-12-08, 4 × « temporarily overloaded » ont tué le tech-lead Z.AI 7 min avant son budget alors qu'il travaillait), `124` budget — au lieu de laisser le CLI retenter ~2 min. ⚠ **Depuis le 2026-11-01, les slugs `*-free` partagent un quota PAR IP ET PAR JOUR UTC** : les runners GitHub partagent leurs IP, donc le bucket est déjà vide et les 3 slugs répondent `Free usage limit reached` — changer de slug ne sert à rien, d'où le watchdog (~3 s par slug) et le repli Z.AI via broker OIDC (quota Z.AI distinct du bucket `*-free` partagé par IP). **`muse-spark-1.3-contributor-free` retiré du catalogue le 2026-10-17.** DeepSeek est **primaire depuis le 2026-10-18** : sur le run 39138087085, `glm` répondait `Upstream request failed: Endpoint is unavailable` au bout de 73 s pendant que DeepSeek travaillait réellement (lint, tests, git) — il était juste étranglé par le budget de repli. Budget par modèle côté dev : **primaire 25 min, replis 12 / 8 min**, rappel 12 / 6 / 5 min (un repli repart de ZÉRO). Relevés le 2026-10-18 après le run 39143795620 (#1203) où les 3 budgets — 18/8/5 — ont été **épuisés en pleine production** : les modèles éditaient et lançaient les tests au moment d'être coupés, 32 min perdues, aucune PR. Un modèle coupé par budget ≠ un modèle mort : vérifier s'il travaillait dans le log avant de conclure.
- ⚠ **Le provider opencode RETIRE ses slugs sans préavis.** Incident 2026-09-25→29 : `muse-spark-1.2-contributor-free` et `nemotron` ont disparu du catalogue → *tous* les agents ont échoué 4 jours de suite avec `UnknownError: Unexpected server error` (~2s, pas un timeout). **Symptôme distinctif : échec INSTANTANÉ (<5s) sur les DEUX modèles du tableau de fallback.**
  → Vérifier `opencode models | grep '^opencode/'` avant de conclure à un souci de clé API, de rate-limit ou de quota. Corriger par `sed` global du slug + re-dispatch (`gh workflow run <wf>.yml -f issue_number=N`).
  → La boucle de repli **avance bien** d'un modèle au suivant (vérifié : le log du 2026-10-17 liste les 3 tentatives à la suite). Un repli qui ne sauve pas ne signifie donc PAS « le primaire bloque la boucle » — chercher une cause **commune aux 3 modèles**, en premier lieu un credential expiré.
- ⚠ **Ne JAMAIS exporter `OPENCODE_API_KEY` pour les modèles `opencode/*-free`.** Ils ne demandent **aucun** credential. Incident 2026-10-17 (#1173) : le secret du repo, posé le 2026-05-24, avait expiré → le provider répondait `This API key has expired` et les **3** modèles mouraient en ~3 s. Symptôme côté run : `Implement (new PR) = failure` avec 3 × `Model failed` consécutifs puis `All model attempts failed` — ça ressemble à des modèles morts, c'est une clé morte. Vérifs qui tranchent : `opencode auth list` ne liste **aucun** provider `opencode`, et un run anonyme aboutit. Test de garde : `workflow-integrity.test.ts` → « Agent workflows send no OpenCode credential ».

### Auto-compaction des mémoires (ARG_MAX guard, 2026-08-23)
- `node scripts/compact-memories.mjs` (= `npm run mem:compact`) : tronque toute string >300c, garde 3 session_notes (500c), 12 known_issues one-liners, budget global par fichier (shared 6KB / agents 4.5KB)
- Exécuté AUTOMATIQUEMENT avant l'injection mémoire dans `opencode.yml` et `reviewer.yml` — jamais besoin de le lancer à la main
- **Règle** : les mémoires = pointeurs courts ; les détails vont dans AGENTS.md / BOSS_PVE.md / git history
- Les gros diffs de PR sont plafonnés à 40k chars dans le prompt reviewer (sinon `Argument list too long` → tous les modèles échouent instantanément)
- **Issues créées par un agent ne trigger jamais `issues:opened/edited`** (events GITHUB_TOKEN bloqués par GitHub) → fix manuel : éditer l'issue (ajouter un espace) ou `gh workflow run opencode.yml -f issue_number=N`. Sweeper dédié retiré (non souhaité).
