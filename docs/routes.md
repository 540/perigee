# Rutas de agentes

Por defecto todos los agentes de una ejecución van al backend `claude-cli`. Un fichero de rutas JSON, que solo lee Perigee, es el único sitio que elige el backend y el modelo de un agente:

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
- Perigee no traduce nombres de modelo: el backend recibe el modelo tal cual. Si una regla manda a `codex-cli`, `opencode-cli` o `antigravity-cli` una llamada con `model: 'haiku'` y no da `model`, el backend recibe `haiku` y falla con su error normal de modelo desconocido, y `agent()` devuelve `null`. Para traducir un modelo de Claude, la regla da el `model` del otro backend.
- Un agente sin regla corre como sin fichero.
- Una regla `"exec": true` no arranca ningún modelo: Perigee ejecuta con `sh -c` el primer bloque de código del prompt con lenguaje `sh` o `bash`, en el directorio de la ejecución y con el entorno de Perigee. En Claude Code, un agente con `Bash` lee el mismo prompt y ejecuta el mismo bloque, así que el script no cambia. Una regla `exec` no admite `backend` ni `model`.
- Con salida 0, el agente devuelve el stdout sin espacios al principio ni al final; con `schema`, el stdout tiene que ser un JSON que cumpla el schema. Un prompt sin bloque `sh` o `bash`, una salida distinta de 0 (el error lleva el código y el final del stderr) o un JSON que no cumple el schema hacen fallar al agente, y `agent()` devuelve `null`. Un comando en segundo plano no bloquea al agente `exec` aunque no redirija `stdout`/`stderr`, y al terminar, fallar o pararse la ejecución Perigee mata los grupos de procesos registrados de sus agentes (`SIGTERM`, 5 s de gracia y `SIGKILL`).
- Un agente `exec` no gasta tokens ni `--budget`, ocupa un hueco de `maxConcurrency` y cuenta para el límite de agentes, pero no ocupa hueco de ningún backend. El journal y `watch` lo muestran con el backend `exec`.
- Cada backend mantiene su `concurrency`, y `maxConcurrency` limita a todos juntos. Un cambio de backend o de modelo, o añadir o quitar una regla `exec`, invalida la caché de `resume` para ese agente.

Dos reglas habituales:

- Toda la ejecución en Codex: `{ "*": [ { "match": {}, "backend": "codex-cli", "model": "gpt-6-luna" } ] }`.
- Un alias de modelo, que manda a Codex cada llamada con `model: 'haiku'`: `{ "*": [ { "match": { "model": "haiku" }, "backend": "codex-cli", "model": "gpt-6-luna" } ] }`.

Perigee usa el primer fichero que existe, sin mezclar:

1. `--routes FILE` de `run` o `resume`. Un fichero que no existe es un error.
2. `.perigeo/routes.json` en el directorio de la ejecución (`--cwd`).
3. `routes.json` en `PERIGEO_HOME` (`~/.perigeo/routes.json`).

Sin fichero, Perigee no cambia nada y no avisa. Perigee valida el fichero al empezar: un JSON inválido, una clave desconocida, un backend desconocido, una regla sin `backend`, `model` ni `exec`, o una regla `exec` con `backend` o `model` paran la ejecución antes del primer agente, con el fichero y la ruta del fallo en el mensaje.

Al terminar, el journal registra un evento `unmatched-route` por cada regla de `*` o del workflow que no coincidió con ningún agente, y `watch` lo muestra. `resume` vuelve a buscar el fichero con el mismo orden desde el directorio de la ejecución, y `run.json` guarda la ruta del fichero usado en `effectiveConfig.routes`.

Si un orquestador lanza Perigee en un worktree del repositorio, solo un `.perigeo/routes.json` incluido en el repositorio llega a ese worktree. El fichero de `PERIGEO_HOME` aplica a todas las ejecuciones de esa máquina cuyo repositorio no tiene uno.

La configuración de cada backend está en [backends.md](backends.md).
