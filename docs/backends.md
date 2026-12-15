# Backends

Un backend lanza el CLI de un agente por cada `agent()` del workflow y traduce su salida al resultado que espera el script. Perigee trae cuatro:

| Backend | CLI | Binario |
| --- | --- | --- |
| `claude-cli` | Claude Code | `claude` |
| `codex-cli` | Codex CLI | `codex` |
| `opencode-cli` | OpenCode | `opencode` |
| `antigravity-cli` | Antigravity CLI | `agy` |

Por defecto todos los agentes van a `claude-cli`. El [fichero de rutas](routes.md) manda un agente a otro backend.

Ese fichero admite además reglas `"exec": true`. Un agente con esa regla no lanza ningún CLI ni gasta tokens: Perigee ejecuta directamente, con `sh -c`, el bloque de código `sh` que lleva su prompt. Sirve para pasos que no necesitan un modelo, como lanzar los tests. El journal y `watch` lo muestran con el backend `exec`.

## Configuración

`~/.perigeo/config.json` guarda la configuración de cada backend, y `PERIGEO_HOME` cambia esa carpeta. `config.json` no elige backend ni traduce modelos: una clave desconocida, como `defaultBackend` o `models`, para la ejecución con un error.

```json
{
  "maxConcurrency": 16,
  "agentTimeoutMinutes": 60,
  "backends": {
    "claude-cli": { "permissionMode": "acceptEdits", "settingSources": ["project", "local"] },
    "codex-cli": { "model": "gpt-6-luna", "sandbox": "workspace-write" }
  }
}
```

Claves generales. Son límites de quien ejecuta, no del workflow: el script decide qué agentes lanza, pero no tiene forma de fijar cuántos corren a la vez ni cuánto pueden tardar.

| Clave | Por defecto | Qué fija |
| --- | --- | --- |
| `maxConcurrency` | 16 | agentes a la vez entre todos los backends |
| `maxAgents` | 1000 | agentes por ejecución |
| `agentTimeoutMinutes` | 60 | tiempo máximo de un agente |

Claves que admite cada backend, dentro de `backends`:

| Clave | Por defecto | Qué fija |
| --- | --- | --- |
| `binary` | el de la tabla de arriba | el binario que lanza |
| `concurrency` | 6 | agentes a la vez en ese backend |
| `model` | ninguno | el modelo cuando ni la regla ni la llamada a `agent()` dan uno |

Tres opciones de `run` y `resume` valen para todos los backends:

- `--concurrency N` cambia la `concurrency` de cada backend.
- `--model MODEL` cambia el `model` de cada backend.
- `--dangerously-skip-permissions` quita los permisos de los agentes. En `claude-cli` pone el modo `bypassPermissions`; en `codex-cli`, el sandbox `danger-full-access`; en `opencode-cli`, `autoApprove`; en `antigravity-cli`, `skipPermissions`.

## claude-cli

| Clave | Por defecto | Qué fija |
| --- | --- | --- |
| `auth` | `subscription` | con `subscription`, Perigee quita `ANTHROPIC_API_KEY` y `ANTHROPIC_AUTH_TOKEN` del entorno de los agentes para que usen la suscripción; con `api-key` los deja, y `ANTHROPIC_API_KEY` tiene que estar en el entorno |
| `permissionMode` | `acceptEdits` | el modo de permisos de `claude -p` |
| `disallowedTools` | `[]` | herramientas prohibidas, que se suman a las de por defecto: `Workflow`, `ScheduleWakeup`, `CronCreate`, `CronDelete` y `RemoteTrigger` |
| `settingSources` | todas | las fuentes de ajustes que lee `claude -p` |

`--permission-mode` cambia el modo de permisos de `claude -p` (`acceptEdits`, `auto`, `manual`, `dontAsk` o `plan`) y gana al de `config.json`. `--disallowed-tools` se repite, una regla por flag, y cada regla se suma a las herramientas prohibidas por defecto y a las de `config.json`. Los dos solo afectan al backend `claude-cli`.

`--setting-sources` (o `settingSources` en `config.json`) es la lista, separada por comas, de las fuentes de ajustes que lee `claude -p`: `user`, `project` y `local`. Con `project,local`, un agente no carga los plugins, hooks, skills, `CLAUDE.md` ni servidores MCP del usuario, y su contexto por turno baja a la mitad; el `.mcp.json` y el `.claude/settings.json` del repo siguen valiendo. Sin la opción, `claude -p` lee todas, como hasta ahora. Solo afecta al backend `claude-cli`.

Claude Code puede arrancar en otro modo sin avisar: con `auto` pedido y el modo auto desactivado (`disableAutoMode`), arranca en `default`, y en `-p` nadie aprueba nada. Perigee lee el modo del evento `init`, lo guarda como `effectivePermissionMode` en el `agent-end` y, si no es el pedido (`manual` cuenta como `default`), corta el agente nada más arrancar y falla la ejecución con un error que nombra los dos modos. El `agent-end` también guarda `permissionDenials`: cuántas veces Claude Code denegó cada herramienta, sin el contenido de la acción.

## codex-cli

| Clave | Por defecto | Qué fija |
| --- | --- | --- |
| `sandbox` | `workspace-write` | el sandbox de `codex`: `read-only`, `workspace-write` o `danger-full-access` |
| `formatTimeoutSeconds` | 300 | el tiempo máximo de cada intento de dar a la respuesta la forma del `schema`; hay tres intentos |

El modelo de la llamada llega a `codex exec -m` tal cual.

## opencode-cli

| Clave | Por defecto | Qué fija |
| --- | --- | --- |
| `autoApprove` | `false` | con `true`, pasa `--auto` a `opencode` |
| `variants` | `low`, `medium` y `high` iguales; `xhigh` y `max` van a `high` | la variante de `opencode` para cada `effort` de `agent()` |

El modelo llega a `opencode run --model`, unido a la variante con `#`.

## antigravity-cli

El backend `antigravity-cli` lanza `agy` con el prompt por stdin (`--input-format stream-json`). En `config.json` admite `binary`, `concurrency`, `model` y `mode` (`accept-edits` por defecto, `auto` o `plan`); `--dangerously-skip-permissions` pone su `skipPermissions` y pasa `--dangerously-skip-permissions` a `agy`. La effort de `agent()` va a `--effort` tal cual. `agy` no da coste: el uso del agente lleva tokens y `costUsd: null`. En `accept-edits`, `agy` deniega en modo headless los comandos que no puede preguntar y termina bien: el `agent-end` lo cuenta en `permissionDenials`. `agy` recibe el entorno de Perigee tal cual: con `GEMINI_HOME`, `AGY_CLI_FORCE_FILE_TOKEN_STORAGE` o `ANTIGRAVITY_APP_DATA_DIR` definidas (por ejemplo, al lanzar Perigee desde una sesión de Antigravity o de T3 Code), `agy` busca la sesión allí y no en `~/.gemini`, y sin sesión el agente falla con `not-authenticated`. Para usar el login habitual, lanza Perigee sin esas variables.

## Cómo añadir un backend

El contrato es la interfaz `Backend` de `src/backends/backend.ts`:

```ts
export interface Backend {
  readonly name: string
  readonly maxConcurrency: number
  run(request: AgentRequest): Promise<AgentResult>
}
```

`run` recibe el prompt, el directorio, el modelo, el `effort`, el `schema` y el `agentType` de la llamada, y devuelve la salida y el uso (tokens, coste, turnos y herramientas). Si el agente falla, lanza un `BackendError` con su motivo; [failures.md](failures.md) lista los motivos.

Los pasos, con `antigravity-cli` como ejemplo:

1. **El backend.** `src/backends/<nombre>/<nombre>-backend.ts` exporta sus ajustes, sus valores por defecto y la clase. Lanza el binario con `detached: true` y avisa de su grupo de procesos con `request.onProcessGroup`, para que Perigee lo pueda matar. Respeta `request.signal`, escribe la salida en `request.transcriptPath` y guarda en `request.unclassifiedPath` la salida que no sabe clasificar.
2. **Las piezas compartidas.** `agentInstructions` (`src/backends/agent-definition.ts`) da las instrucciones de un `agentType`. `schemaProblem` (`src/backends/structured-output.ts`) dice por qué una salida no cumple el `schema`. `startFailureReason` distingue un binario que no está de otro fallo al lanzarlo.
3. **El registro.** En `src/config/config.ts`: el nombre en `BACKEND_NAMES`, el tipo en `Config`, los valores por defecto, las claves en el schema de `config.json`, las opciones del comando y la instancia en `backendsFor`. El fichero de rutas acepta el nombre nuevo sin más cambios.
4. **El binario falso.** `test/fake-<binario>/` tiene un script que registra sus argumentos, su stdin y su directorio, y devuelve una grabación. `src/testing/fake-<binario>.ts` lo prepara para los tests.
5. **Las grabaciones.** `test/fixtures/<nombre>/` guarda salidas del CLI real, una por caso: texto, schema, herramientas, modelo desconocido, sin sesión y límite de uso. Un script en `scripts/` las regraba y limpia las rutas de tu máquina. Un caso que no se puede provocar se escribe a mano con el sufijo `.synthetic`.
6. **Los tests.** `src/backends/<nombre>/<nombre>-backend.test.ts` recorre las grabaciones con el binario falso en el `PATH`. `npm run check` tiene que pasar.
7. **La documentación.** Una sección en este fichero, la fila del backend en el README y sus motivos de fallo en [failures.md](failures.md).
