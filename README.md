# perigeo

Ejecuta workflows de Claude Code (los scripts `.mjs` de la herramienta `Workflow`) fuera de una sesión de Claude Code. Cada `agent()` del script se lanza como un `claude -p` independiente, y el estado de cada ejecución queda en disco para seguirla, pararla y reanudarla.

## Requisitos

- Node 24 o superior.
- El CLI de cada backend que use la ejecución, en el `PATH` y con sesión iniciada. Sin fichero de rutas, todos los agentes van a `claude-cli`. No hace falta instalar los demás.
  - `claude-cli`: Claude Code (`claude`), con sesión iniciada con tu suscripción (`claude` y después `/login`). Por defecto perigeo quita `ANTHROPIC_API_KEY` y `ANTHROPIC_AUTH_TOKEN` del entorno de los agentes para que usen la suscripción.
  - `codex-cli`: Codex CLI (`codex`).
  - `opencode-cli`: OpenCode (`opencode`).
  - `antigravity-cli`: Antigravity CLI (`agy`), con el login de Google.
- Los plugins y agentes que use el workflow, instalados en tu Claude Code igual que si lo lanzaras con la herramienta `Workflow`.

## Instalación

```bash
git clone https://github.com/540/perigee.git
cd perigee
npm install   # instala dependencias y compila a dist/
npm link      # deja el comando perigeo en el PATH
```

El repositorio se llama `perigee`. El comando y el paquete se llaman `perigeo`.

## Uso

Desde el repositorio sobre el que va a trabajar el workflow:

```bash
perigeo --version                               # versión instalada
perigeo list                                    # workflows de .claude/workflows/ y de los plugins instalados
perigeo run implement --args '{"ticket":"X"}'   # por nombre o por ruta a un .mjs; imprime el runId y sigue la ejecución
perigeo watch <runId>                           # seguir una ejecución
perigeo runs                                    # ejecuciones guardadas
perigeo stop <runId>                            # parar (y limpiar grupos de procesos del run)
perigeo resume <runId>                          # reanudar reutilizando los agentes que ya terminaron
```

`run` deja la ejecución en segundo plano: cerrar la vista con Ctrl+C no la para. Con `--foreground` se queda en primer plano.

Opciones de `run` y `resume`: `--concurrency N`, `--agent-timeout MINUTES`, `--model MODEL`, `--budget TOKENS`, `--permission-mode MODE`, `--disallowed-tools RULE`, `--setting-sources LIST`, `--routes FILE` y `--dangerously-skip-permissions`.

`--permission-mode` cambia el modo de permisos de `claude -p` (`acceptEdits`, `auto`, `manual`, `dontAsk` o `plan`) y gana al de `config.json`. `--disallowed-tools` se repite, una regla por flag, y cada regla se suma a las herramientas prohibidas por defecto y a las de `config.json`. Los dos solo afectan al backend `claude-cli`.

`--setting-sources` (o `settingSources` en `config.json`) es la lista, separada por comas, de las fuentes de ajustes que lee `claude -p`: `user`, `project` y `local`. Con `project,local`, un agente no carga los plugins, hooks, skills, `CLAUDE.md` ni servidores MCP del usuario, y su contexto por turno baja a la mitad; el `.mcp.json` y el `.claude/settings.json` del repo siguen valiendo. Sin la opción, `claude -p` lee todas, como hasta ahora. Solo afecta al backend `claude-cli`.

Claude Code puede arrancar en otro modo sin avisar: con `auto` pedido y el modo auto desactivado (`disableAutoMode`), arranca en `default`, y en `-p` nadie aprueba nada. perigeo lee el modo del evento `init`, lo guarda como `effectivePermissionMode` en el `agent-end` y, si no es el pedido (`manual` cuenta como `default`), corta el agente nada más arrancar y falla la ejecución con un error que nombra los dos modos. El `agent-end` también guarda `permissionDenials`: cuántas veces Claude Code denegó cada herramienta, sin el contenido de la acción.

### Por qué falla un agente o una ejecución

Un agente que falla termina con un `agent-end` con `output: null`, `reason` (el de siempre: `error`, `schema-mismatch`, `timeout`, `usage-limit`, `spawn-failed` o `cancelled`) y `failureReason`, un valor cerrado más fino:

| `failureReason` | `reason` | De dónde sale |
| --- | --- | --- |
| `binary-not-found` | `spawn-failed` | el `ENOENT` al lanzar el binario (`claude`, `codex`, `opencode`, `agy` o `sh`) |
| `spawn-failed` | `spawn-failed` | cualquier otro error al lanzar el binario |
| `permission-mode-mismatch` | `spawn-failed` | el `permissionMode` del evento `init` de `claude` no es el pedido |
| `not-authenticated` | `spawn-failed` | `claude`: un `result` con `api_error_status: 401`, o un mensaje `assistant` del propio agente (no de un subagente) con `error: "authentication_failed"` y sin estado HTTP o con 401 (sin sesión, sesión caducada, clave inválida); `opencode`: HTTP 401 o `provider.auth`; `agy`: un `AGY_ERROR` con `UNAUTHENTICATED` o `authentication failed`/`required` en el error |
| `usage-limit` | `usage-limit` | `claude`: un `rate_limit_event` con `status: "rejected"`; `codex` y `opencode`: el texto del error; `agy`: un turno fallido con un `AGY_ERROR` con `RESOURCE_EXHAUSTED`, o con `429`, `rate limit` o `quota` en el error |
| `api-error` | `error` | `claude`: un `result` con `terminal_reason: "api_error"`, o un `authentication_failed` con otro estado HTTP (Claude Code marca así, por ejemplo, un 403 de un proxy); `opencode`: un error con estado HTTP, que deja su salida en `unclassified/`, o un 429 que sigue tras los reintentos; `agy`: un fallo con línea `AGY_ERROR` en stderr |
| `timeout` | `timeout` | el agente pasó de `--agent-timeout` |
| `killed` | `error` | `claude`, `agy` y `exec`: el proceso terminó por una señal que no mandó perigeo. `codex` y `opencode` no miran la señal: dan `unclassified` |
| `schema-mismatch` | `schema-mismatch` | la salida no cumple el schema |
| `command-failed` | `error` | un agente `exec` salió con código distinto de 0 o escribió demasiado |
| `cancelled` | `cancelled` | perigeo paró al agente: la ejecución se paró, o el script terminó, falló o lo abortó un `spawn-failed` mientras el agente seguía en marcha |
| `unclassified` | `error` | lo demás; la salida de `claude -p`, `codex`, `opencode` o `agy` queda en `unclassified/<label>.jsonl` |

Con `usage-limit`, el `agent-end` lleva `retryAt` (ISO) cuando `claude` dice cuándo se reinicia el límite: el `resetsAt` más tardío de las ventanas rechazadas del `rate_limit_event`. Un `not-authenticated` hace fallar la ejecución entera, como un binario que no está, porque fallaría igual en todos los agentes. `claude` sin sesión respeta `--permission-mode`, pero con el modo auto desactivado en sus settings arranca en `default`: perigeo lo corta igualmente en el `init`, antes de que llame al modelo, y como `claude` ya ha escrito su `authentication_failed` sin llamar a nada, el motivo es `not-authenticated` y no `permission-mode-mismatch`.

El `run-end` y `run.json` de una ejecución `failed` llevan, junto al `error` de siempre, `failure`: `reason`, y cuando la causa es un agente, `agentId`, `label`, `phase` y `retryAt`. El motivo es el `failureReason` del agente que hizo fallar la ejecución (un `spawn-failed`), si no el límite de uso si algún agente lo alcanzó, y si no un motivo de la propia ejecución: `budget-exhausted`, `agent-limit` (más de 1000 agentes) o `workflow-error` (el script lanzó). El límite de uso gana aunque el script fallara después por otra cosa, porque reanudar tras el reinicio es lo que lo arregla; ese otro error sigue en `error`. Con el límite, `failure` nombra al primer agente que lo alcanzó y `retryAt` es el reinicio más tardío de todos los que lo alcanzaron. Un `retryAt` que ya pasó se lee como "ahora". Una ejecución `failed` o `completed` con agentes fallidos lleva además `agentFailures`, la lista de esos agentes con `agentId`, `label`, `phase`, `reason` (su `failureReason`) y `retryAt`: así se ve un agente que agotó su tiempo aunque el script siguiera con su `null`. Los agentes que perigeo para al terminar el script quedan con `cancelled` en su `agent-end` y no entran en `agentFailures`: no son fallos de la ejecución, y su `agent-end` llega antes del `run-end`. Una ejecución `stopped` no lleva ninguno de los dos. `watch` añade los dos al final de la línea `run-end`.

Si `run` o `resume` fallan antes de empezar la ejecución, no hay journal: después del error, stderr lleva una línea `perigeo: failure: <motivo>`, con `workflow-not-found`, `invalid-workflow` o `invalid-config`.

### Rutas de agentes

Por defecto todos los agentes de una ejecución van al backend `claude-cli`. Un fichero de rutas JSON, que solo lee perigeo, es el único sitio que elige el backend y el modelo de un agente:

```json
{
  "*": [{ "match": { "model": "haiku" }, "backend": "codex-cli", "model": "gpt-6-luna" }],
  "implement": [
    { "match": { "label": "review:*" }, "backend": "codex-cli" },
    { "match": { "phase": "Plan", "agentType": "acme:planner" }, "model": "opus" },
    { "match": { "label": "test:*" }, "exec": true }
  ]
}
```

- Cada clave es el `meta.name` de un workflow; `*` aplica a todos. Las reglas de `*` van primero y las del workflow después.
- Gana la última regla que coincide, entera: sus campos no se mezclan con los de otras reglas.
- `match` acepta `label`, `phase`, `model` y `agentType`, y todos los que aparecen tienen que coincidir. `match: {}` coincide con todos los agentes.
- Un valor admite el comodín `*` y ninguna otra sintaxis. Un agente sin valor para un selector no coincide con él.
- `model` es la opción `model` tal como la escribe la llamada a `agent()`. `phase` es la fase que el journal registra para el agente.
- Una regla da `backend` (`claude-cli`, `codex-cli`, `opencode-cli` o `antigravity-cli`), `model` o los dos. Sin `backend`, el agente va a `claude-cli`.
- El modelo es el de la regla; si no tiene, el de la llamada; si no tiene, el `model` del backend al que va en `config.json`.
- perigeo no traduce nombres de modelo: el backend recibe el modelo tal cual. Si una regla manda a `codex-cli`, `opencode-cli` o `antigravity-cli` una llamada con `model: 'haiku'` y no da `model`, el backend recibe `haiku` y falla con su error normal de modelo desconocido, y `agent()` devuelve `null`. Para traducir un modelo de Claude, la regla da el `model` del otro backend.
- Un agente sin regla corre como sin fichero.
- Una regla `"exec": true` no arranca ningún modelo: perigeo ejecuta con `sh -c` el primer bloque de código del prompt con lenguaje `sh` o `bash`, en el directorio de la ejecución y con el entorno de perigeo. En Claude Code, un agente con `Bash` lee el mismo prompt y ejecuta el mismo bloque, así que el script no cambia. Una regla `exec` no admite `backend` ni `model`.
- Con salida 0, el agente devuelve el stdout sin espacios al principio ni al final; con `schema`, el stdout tiene que ser un JSON que cumpla el schema. Un prompt sin bloque `sh` o `bash`, una salida distinta de 0 (el error lleva el código y el final del stderr) o un JSON que no cumple el schema hacen fallar al agente, y `agent()` devuelve `null`. Un comando en segundo plano no bloquea al agente `exec` aunque no redirija `stdout`/`stderr`, y al terminar, fallar o pararse la ejecución perigeo mata los grupos de procesos registrados de sus agentes (`SIGTERM`, 5 s de gracia y `SIGKILL`).
- Un agente `exec` no gasta tokens ni `--budget`, ocupa un hueco de `maxConcurrency` y cuenta para el límite de agentes, pero no ocupa hueco de ningún backend. El journal y `watch` lo muestran con el backend `exec`.
- Cada backend mantiene su `concurrency`, y `maxConcurrency` limita a todos juntos. Un cambio de backend o de modelo, o añadir o quitar una regla `exec`, invalida la caché de `resume` para ese agente.

Dos reglas habituales:

- Toda la ejecución en Codex: `{ "*": [ { "match": {}, "backend": "codex-cli", "model": "gpt-6-luna" } ] }`.
- Un alias de modelo, que manda a Codex cada llamada con `model: 'haiku'`: `{ "*": [ { "match": { "model": "haiku" }, "backend": "codex-cli", "model": "gpt-6-luna" } ] }`.

perigeo usa el primer fichero que existe, sin mezclar:

1. `--routes FILE` de `run` o `resume`. Un fichero que no existe es un error.
2. `.perigeo/routes.json` en el directorio de la ejecución (`--cwd`).
3. `routes.json` en `PERIGEO_HOME` (`~/.perigeo/routes.json`).

Sin fichero, perigeo no cambia nada y no avisa. perigeo valida el fichero al empezar: un JSON inválido, una clave desconocida, un backend desconocido, una regla sin `backend`, `model` ni `exec`, o una regla `exec` con `backend` o `model` paran la ejecución antes del primer agente, con el fichero y la ruta del fallo en el mensaje.

Al terminar, el journal registra un evento `unmatched-route` por cada regla de `*` o del workflow que no coincidió con ningún agente, y `watch` lo muestra. `resume` vuelve a buscar el fichero con el mismo orden desde el directorio de la ejecución, y `run.json` guarda la ruta del fichero usado en `effectiveConfig.routes`.

Si un orquestador lanza perigeo en un worktree del repositorio, solo un `.perigeo/routes.json` incluido en el repositorio llega a ese worktree. El fichero de `PERIGEO_HOME` aplica a todas las ejecuciones de esa máquina cuyo repositorio no tiene uno.

Las ejecuciones se guardan en `~/.perigeo/runs/<runId>/` (`journal.jsonl`, `run.json` y la salida de cada agente en `agents/`). `PERIGEO_HOME` cambia esa carpeta, y `~/.perigeo/config.json` guarda la configuración de cada backend (binario, concurrencia, modo de permisos, modelo por defecto…). `config.json` no elige backend ni traduce modelos: una clave desconocida, como `defaultBackend` o `models`, para la ejecución con un error.

El backend `antigravity-cli` lanza `agy` con el prompt por stdin (`--input-format stream-json`). En `config.json` admite `binary`, `concurrency`, `model` y `mode` (`accept-edits` por defecto, `auto` o `plan`); `--dangerously-skip-permissions` pone su `skipPermissions` y pasa `--dangerously-skip-permissions` a `agy`. La effort de `agent()` va a `--effort` tal cual. `agy` no da coste: el uso del agente lleva tokens y `costUsd: null`. En `accept-edits`, `agy` deniega en modo headless los comandos que no puede preguntar y termina bien: el `agent-end` lo cuenta en `permissionDenials`. `agy` recibe el entorno de perigeo tal cual: con `GEMINI_HOME`, `AGY_CLI_FORCE_FILE_TOKEN_STORAGE` o `ANTIGRAVITY_APP_DATA_DIR` definidas (por ejemplo, al lanzar perigeo desde una sesión de Antigravity o de T3 Code), `agy` busca la sesión allí y no en `~/.gemini`, y sin sesión el agente falla con `not-authenticated`. Para usar el login habitual, lanza perigeo sin esas variables.

## Límites

perigeo no admite todavía dos funciones de la herramienta `Workflow`. Un script que las usa falla con el error `… is not supported in this version of perigeo`:

- `isolation: 'worktree'` en una llamada a `agent()`.
- `workflow()`, que lanza otro workflow como subpaso.

[docs/workflows.md](docs/workflows.md) marca con «Con perigeo» las demás diferencias con la herramienta `Workflow`.

## Desarrollo

Ver [CLAUDE.md](CLAUDE.md) para los comandos de comprobación (`npm run check`, `smoke`, `mutate`, `differential`) y [docs/workflows.md](docs/workflows.md) para las funciones de los workflows.

## Contribuciones

Las aportaciones son bienvenidas.

- Si encuentras un error o echas en falta una función, abre un issue. Los [límites](#límites) de arriba son un buen punto de partida.
- Antes de una pull request grande, cuenta en un issue qué quieres cambiar.
- Una pull request tiene que pasar `npm run check`. El CI lo lanza en cada una.

Para avisar de un problema de seguridad, sigue [SECURITY.md](SECURITY.md).

## Licencia

El código y la documentación están bajo [Apache License 2.0](LICENSE). El nombre de 540 queda fuera de esa licencia, y perigeo no tiene relación con los fabricantes de las herramientas que lanza (ver [NOTICE](NOTICE)).
