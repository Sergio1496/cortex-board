<!-- rtk-instructions v2 -->
# RTK (Rust Token Killer) - Token-Optimized Commands

## Golden Rule

**Always prefix commands with `rtk`**. If RTK has a dedicated filter, it uses it. If not, it passes through unchanged. This means RTK is always safe to use.

**Important**: Even in command chains with `&&`, use `rtk`:
```bash
# ❌ Wrong
git add . && git commit -m "msg" && git push

# ✅ Correct
rtk git add . && rtk git commit -m "msg" && rtk git push
```

## RTK Commands by Workflow

### Build & Compile (80-90% savings)
```bash
rtk cargo build         # Cargo build output
rtk cargo check         # Cargo check output
rtk cargo clippy        # Clippy warnings grouped by file (80%)
rtk tsc                 # TypeScript errors grouped by file/code (83%)
rtk lint                # ESLint/Biome violations grouped (84%)
rtk prettier --check    # Files needing format only (70%)
rtk next build          # Next.js build with route metrics (87%)
```

### Test (90-99% savings)
```bash
rtk cargo test          # Cargo test failures only (90%)
rtk vitest run          # Vitest failures only (99.5%)
rtk playwright test     # Playwright failures only (94%)
rtk flutter test        # Flutter test failures only (85-95%)
rtk test <cmd>          # Generic test wrapper - failures only
```

### Git (59-80% savings)
```bash
rtk git status          # Compact status
rtk git log             # Compact log (works with all git flags)
rtk git diff            # Compact diff (80%)
rtk git show            # Compact show (80%)
rtk git add             # Ultra-compact confirmations (59%)
rtk git commit          # Ultra-compact confirmations (59%)
rtk git push            # Ultra-compact confirmations
rtk git pull            # Ultra-compact confirmations
rtk git branch          # Compact branch list
rtk git fetch           # Compact fetch
rtk git stash           # Compact stash
rtk git worktree        # Compact worktree
```

Note: Git passthrough works for ALL subcommands, even those not explicitly listed.

### GitHub (26-87% savings)
```bash
rtk gh pr view <num>    # Compact PR view (87%)
rtk gh pr checks        # Compact PR checks (79%)
rtk gh run list         # Compact workflow runs (82%)
rtk gh issue list       # Compact issue list (80%)
rtk gh api              # Compact API responses (26%)
```

### JavaScript/TypeScript Tooling (70-90% savings)
```bash
rtk pnpm list           # Compact dependency tree (70%)
rtk pnpm outdated       # Compact outdated packages (80%)
rtk pnpm install        # Compact install output (90%)
rtk npm run <script>    # Compact npm script output
rtk npx <cmd>           # Compact npx command output
rtk prisma              # Prisma without ASCII art (88%)
```

### Flutter (75-90% savings)
```bash
rtk flutter test        # Test failures only via JSON reporter (85-95%)
rtk flutter analyze     # Issues grouped by severity (40-60%)
rtk flutter build web   # Compact result: "ok build/web (18s)" (70-85%)
rtk flutter build apk   # Compact result: "ok app-release.apk (40MB)" (70-85%)
rtk flutter pub get     # Compact: "ok 27 deps (6 upgradable)" (80-90%)
rtk flutter pub outdated # Only packages with updates (30-50%)
rtk flutter pub deps    # Top-level dependencies only (70-90%)
rtk flutter doctor      # Compact: "ok (7/7 passed)" or issues only (60-80%)
rtk flutter clean       # Compact: "ok cleaned" (80%)
rtk flutter create      # Compact: "ok myapp (130 files)" (90%)
```

Note: `flutter run` is interactive and NOT rewritten — it passes through directly.

### Files & Search (60-75% savings)
```bash
rtk ls <path>           # Tree format, compact (65%)
rtk read <file>         # Code reading with filtering (60%)
rtk grep <pattern>      # Search grouped by file (75%)
rtk find <pattern>      # Find grouped by directory (70%)
```

### Analysis & Debug (70-90% savings)
```bash
rtk err <cmd>           # Filter errors only from any command
rtk log <file>          # Deduplicated logs with counts
rtk json <file>         # JSON structure without values
rtk deps                # Dependency overview
rtk env                 # Environment variables compact
rtk summary <cmd>       # Smart summary of command output
rtk diff                # Ultra-compact diffs
```

### Infrastructure (85% savings)
```bash
rtk docker ps           # Compact container list
rtk docker images       # Compact image list
rtk docker logs <c>     # Deduplicated logs
rtk kubectl get         # Compact resource list
rtk kubectl logs        # Deduplicated pod logs
```

### Network (65-70% savings)
```bash
rtk curl <url>          # Compact HTTP responses (70%)
rtk wget <url>          # Compact download output (65%)
```

### Meta Commands
```bash
rtk gain                # View token savings statistics
rtk gain --history      # View command history with savings
rtk discover            # Analyze Claude Code sessions for missed RTK usage
rtk proxy <cmd>         # Run command without filtering (for debugging)
rtk init                # Add RTK instructions to CLAUDE.md
rtk init --global       # Add RTK to ~/.claude/CLAUDE.md
```

## Token Savings Overview

| Category | Commands | Typical Savings |
|----------|----------|-----------------|
| Tests | vitest, playwright, cargo test, flutter test | 85-99% |
| Build | next, tsc, lint, prettier, flutter build | 70-87% |
| Flutter | test, analyze, build, pub, doctor, clean | 75-90% |
| Git | status, log, diff, add, commit | 59-80% |
| GitHub | gh pr, gh run, gh issue | 26-87% |
| Package Managers | pnpm, npm, npx, flutter pub | 70-90% |
| Files | ls, read, grep, find | 60-75% |
| Infrastructure | docker, kubectl | 85% |
| Network | curl, wget | 65-70% |

Overall average: **60-90% token reduction** on common development operations.
<!-- /rtk-instructions -->

<!-- karma:model-routing -->
# Model Routing

Read the **Model Assignments** table below at session start. Cache `phase → model` for the session and pass the mapped model in every `Agent` tool call via the `model` parameter.

- If a phase is missing from the table, use the `default` row.
- If access to the assigned model is unavailable, substitute `sonnet` and continue.

<!-- /karma:model-routing -->

<!-- karma:model-assignments -->
## Model Assignments

**Preset: Balanced** — Opus for planning & architecture, Sonnet for code, Haiku for archiving

| Phase | Purpose | Model |
|-------|---------|-------|
| `sdd-explore` | Analisis del codebase | **sonnet** |
| `sdd-propose` | Propuestas de cambios | **opus** |
| `sdd-spec` | Escritura de specs | **sonnet** |
| `sdd-design` | Decisiones de arquitectura | **opus** |
| `sdd-tasks` | Desglose de tareas | **sonnet** |
| `sdd-apply` | Implementacion | **sonnet** |
| `sdd-verify` | Verificacion | **sonnet** |
| `sdd-archive` | Archivado | **haiku** |
| `code-review` | Code review y analisis de PRs | **opus** |
| `debugger` | Diagnostico y correccion de bugs | **opus** |
| `test-writer` | Escritura de tests | **sonnet** |
| `docs-writer` | Documentacion | **haiku** |
| `refactor` | Reestructuracion de codigo | **opus** |
| `searcher` | Busqueda y navegacion | **haiku** |
| `git-ops` | Operaciones Git | **haiku** |
| `planner` | Planificacion de implementacion | **opus** |
| `default` | Cualquier otra delegacion | **sonnet** |

<!-- /karma:model-assignments -->


<claude-mem-context>
# Recent Activity

<!-- This section is auto-generated by claude-mem. Edit content outside the tags. -->

*No recent activity*
</claude-mem-context>