# Project Instructions for AI Agents

This file provides instructions and context for AI coding agents working on this project.

<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:ca08a54f -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

## Session Completion

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   bd dolt push
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds
<!-- END BEADS INTEGRATION -->


## Build & Test

Node 24. TypeScript compilado con `tsc`; los tests (`node --test`) importan los `.ts` directamente con el type stripping de Node.

```bash
npm install                  # dependencias y compilación a dist/ (prepare)
npm link                     # instala el binario perigeo
npm run check                # tsc (src y tools) + biome check + node --test sobre src/ y tools/
npm run mutate               # mutación de tablas: cada celda de salida de los .cases.ts debe tener un test que la defienda
npm run smoke                # workflow de humo test/smoke/smoke.mjs con el claude real y Haiku, y test/smoke/resume.mjs reanudado desde la caché (cuesta céntimos)
npm run differential        # test/differential/reference.mjs por la herramienta Workflow de claude -p y por perigeo, con resume, y tabla de diferencias (cuesta céntimos); -- --record regraba test/fixtures/differential/
scripts/record-fixtures.sh   # regraba test/fixtures/claude-cli/*.jsonl con el claude real y Haiku
scripts/record-agy-fixtures.sh  # regraba test/fixtures/antigravity-cli/ con el agy real y gemini-4-carbon (salvo usage-limit.synthetic)
```

- **No se cierra un bead con `npm run check` en rojo.** El hook de pre-commit (`.beads/hooks/pre-commit`, vía `core.hooksPath`) lanza `npm run check` y rechaza el commit si falla.
- `npm run smoke` no forma parte de `npm run check`: se lanza a mano, y cada ticket que toca el backend o la ejecución le añade lo suyo antes de cerrarse.
- `npm run differential` tampoco forma parte de `npm run check`. El lado de Claude Code lee el journal en `<sesión>/subagents/workflows/<runId>/journal.jsonl` y el estado (valor devuelto, `logs`, `status`, agentes `cached`) en `<sesión>/workflows/<runId>.json`; la ruta sale del `Transcript dir:` que devuelve la herramienta `Workflow`.
- Los tests del backend `claude -p` usan el binario falso `test/fake-claude/claude` en el `PATH`: registra argumentos, stdin y directorio de trabajo, y devuelve la grabación real de `test/fixtures/claude-cli/`.
- **No se cierra un bead que añade o cambia tablas si `npm run mutate -- <fichero.cases.ts>` sobre sus `.cases.ts` deja celdas `survived` o `no-test`.** `--report <ruta>` escribe el informe JSON.
- Los `**/__cases__/*.cases.ts` son tablas de casos generadas y nunca se editan a mano. Cada test que recorre una tabla lleva el `id` de la fila en su nombre.

## Architecture Overview

_Add a brief overview of your project architecture_

## Conventions & Patterns

_Add your project-specific conventions here_
