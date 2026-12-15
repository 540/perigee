# Por qué falla un agente o una ejecución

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
| `killed` | `error` | `claude`, `agy` y `exec`: el proceso terminó por una señal que no mandó Perigee. `codex` y `opencode` no miran la señal: dan `unclassified` |
| `schema-mismatch` | `schema-mismatch` | la salida no cumple el schema |
| `command-failed` | `error` | un agente `exec` salió con código distinto de 0 o escribió demasiado |
| `cancelled` | `cancelled` | Perigee paró al agente: la ejecución se paró, o el script terminó, falló o lo abortó un `spawn-failed` mientras el agente seguía en marcha |
| `unclassified` | `error` | lo demás; la salida de `claude -p`, `codex`, `opencode` o `agy` queda en `unclassified/<label>.jsonl` |

Con `usage-limit`, el `agent-end` lleva `retryAt` (ISO) cuando `claude` dice cuándo se reinicia el límite: el `resetsAt` más tardío de las ventanas rechazadas del `rate_limit_event`. Un `not-authenticated` hace fallar la ejecución entera, como un binario que no está, porque fallaría igual en todos los agentes. `claude` sin sesión respeta `--permission-mode`, pero con el modo auto desactivado en sus settings arranca en `default`: Perigee lo corta igualmente en el `init`, antes de que llame al modelo, y como `claude` ya ha escrito su `authentication_failed` sin llamar a nada, el motivo es `not-authenticated` y no `permission-mode-mismatch`.

El `run-end` y `run.json` de una ejecución `failed` llevan, junto al `error` de siempre, `failure`: `reason`, y cuando la causa es un agente, `agentId`, `label`, `phase` y `retryAt`. El motivo es el `failureReason` del agente que hizo fallar la ejecución (un `spawn-failed`), si no el límite de uso si algún agente lo alcanzó, y si no un motivo de la propia ejecución: `budget-exhausted`, `agent-limit` (más de 1000 agentes) o `workflow-error` (el script lanzó). El límite de uso gana aunque el script fallara después por otra cosa, porque reanudar tras el reinicio es lo que lo arregla; ese otro error sigue en `error`. Con el límite, `failure` nombra al primer agente que lo alcanzó y `retryAt` es el reinicio más tardío de todos los que lo alcanzaron. Un `retryAt` que ya pasó se lee como "ahora". Una ejecución `failed` o `completed` con agentes fallidos lleva además `agentFailures`, la lista de esos agentes con `agentId`, `label`, `phase`, `reason` (su `failureReason`) y `retryAt`: así se ve un agente que agotó su tiempo aunque el script siguiera con su `null`. Los agentes que Perigee para al terminar el script quedan con `cancelled` en su `agent-end` y no entran en `agentFailures`: no son fallos de la ejecución, y su `agent-end` llega antes del `run-end`. Una ejecución `stopped` no lleva ninguno de los dos. `watch` añade los dos al final de la línea `run-end`.

Si `run` o `resume` fallan antes de empezar la ejecución, no hay journal: después del error, stderr lleva una línea `perigeo: failure: <motivo>`, con `workflow-not-found`, `invalid-workflow` o `invalid-config`.
