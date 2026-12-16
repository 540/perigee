# Instrucciones del proyecto para agentes

## Tareas

Los issues de GitHub son el registro público de errores y peticiones. El equipo de 540 lleva además su trabajo diario con **bd (beads)**, que es opcional: si no lo tienes instalado, ignora las menciones a beads de este fichero.

```bash
bd ready              # trabajo disponible
bd show <id>          # detalle de una tarea
bd update <id> --claim  # coger una tarea
bd close <id>         # cerrarla
```

## Build & Test

Node 24. TypeScript compilado con `tsc`; los tests (`node --test`) importan los `.ts` directamente con el type stripping de Node.

```bash
npm install                  # dependencias y compilación a dist/ (prepare)
npm link                     # instala el binario perigee
npm run check                # tsc (src y tools) + biome check + node --test sobre src/ y tools/
npm run mutate               # mutación de tablas: cada celda de salida de los .cases.ts debe tener un test que la defienda
npm run smoke                # workflow de humo test/smoke/smoke.mjs con el claude real y Haiku, y test/smoke/resume.mjs reanudado desde la caché (cuesta céntimos)
npm run differential        # test/differential/reference.mjs por la herramienta Workflow de claude -p y por perigee, con resume, y tabla de diferencias (cuesta céntimos); -- --record regraba test/fixtures/differential/
scripts/record-fixtures.sh   # regraba test/fixtures/claude-cli/*.jsonl con el claude real y Haiku
scripts/record-agy-fixtures.sh  # regraba test/fixtures/antigravity-cli/ con el agy real y gemini-4-carbon (salvo usage-limit.synthetic)
```

- **No se cierra un bead ni se fusiona una pull request con `npm run check` en rojo.** El CI (`.github/workflows/pr.yml`) lo lanza en cada pull request. Con beads, el hook de pre-commit (`.beads/hooks/pre-commit`, vía `core.hooksPath`) también lo lanza y rechaza el commit si falla.
- `npm run smoke` no forma parte de `npm run check`: se lanza a mano, y cada ticket que toca el backend o la ejecución le añade lo suyo antes de cerrarse.
- `npm run differential` tampoco forma parte de `npm run check`. El lado de Claude Code lee el journal en `<sesión>/subagents/workflows/<runId>/journal.jsonl` y el estado (valor devuelto, `logs`, `status`, agentes `cached`) en `<sesión>/workflows/<runId>.json`; la ruta sale del `Transcript dir:` que devuelve la herramienta `Workflow`.
- Los tests del backend `claude -p` usan el binario falso `test/fake-claude/claude` en el `PATH`: registra argumentos, stdin y directorio de trabajo, y devuelve la grabación real de `test/fixtures/claude-cli/`.
- **No se cierra un bead que añade o cambia tablas si `npm run mutate -- <fichero.cases.ts>` sobre sus `.cases.ts` deja celdas `survived` o `no-test`.** `--report <ruta>` escribe el informe JSON.
- Los `**/__cases__/*.cases.ts` son tablas de casos generadas y nunca se editan a mano. Cada test que recorre una tabla lleva el `id` de la fila en su nombre.

## Arquitectura

Perigee carga un script de workflow, ejecuta su código y lanza cada `agent()` como un proceso de un CLI de agentes. Cada carpeta de `src/` es una pieza:

- `cli/`: los comandos (`run`, `resume`, `watch`, `runs`, `stop`, `list`) y sus opciones.
- `loader/`: encuentra el workflow por nombre o por ruta, lo analiza y valida su `meta`.
- `config/`: lee y valida `config.json` y lo combina con las opciones del comando.
- `routes/`: lee y valida el fichero de rutas.
- `runtime/`: ejecuta el script. Aplica la concurrencia, el presupuesto, las rutas y la política de fallos, y limpia los grupos de procesos.
- `backends/`: un backend por CLI (`claude-cli`, `codex-cli`, `opencode-cli`, `antigravity-cli`). Lanza el binario y traduce su salida.
- `exec/`: el backend sin modelo de las reglas `"exec": true`.
- `journal/`: el directorio de cada ejecución, con su `journal.jsonl` y su `run.json`.
- `differential/`: compara una ejecución de Perigee con la misma en la herramienta `Workflow`.
- `testing/`: binarios falsos y utilidades de los tests.

`specs/` tiene una página por fichero de `src/`. `docs/workflows.md` explica las funciones de los workflows.
