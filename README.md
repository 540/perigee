# Perigee

Perigee ejecuta workflows de Claude Code (los scripts `.mjs` de la herramienta `Workflow`) fuera de una sesión de Claude Code. Lanza cada `agent()` del script como un proceso independiente de un CLI de agentes: Claude Code, Codex, OpenCode o Antigravity. El estado de cada ejecución queda en disco para seguirla, pararla y reanudarla.

## Requisitos

- Node 24 o superior.
- El CLI de cada backend que use la ejecución, en el `PATH` y con sesión iniciada. Sin fichero de rutas, todos los agentes van a `claude-cli`, así que no hace falta instalar los demás. La tabla de [Backends](#backends) dice qué CLI pide cada uno.
- Los plugins y agentes que use el workflow, instalados en tu Claude Code igual que si lo lanzaras con la herramienta `Workflow`.

## Instalación

```bash
git clone https://github.com/540/perigee.git
cd perigee
npm install   # instala dependencias y compila a dist/
npm link      # deja el comando perigee en el PATH
```

Hasta la versión 0.6.0 el comando se llamaba `perigeo`. La [release 1.0.0](https://github.com/540/perigee/releases/tag/v1.0.0) explica cómo pasar a `perigee`.

## Uso

Desde el repositorio sobre el que va a trabajar el workflow:

```bash
perigee --version                               # versión instalada
perigee list                                    # workflows de .claude/workflows/ y de los plugins instalados
perigee run implement --args '{"ticket":"X"}'   # por nombre o por ruta a un .mjs; imprime el runId y sigue la ejecución
perigee watch <runId>                           # seguir una ejecución
perigee runs                                    # ejecuciones guardadas
perigee stop <runId>                            # parar (y limpiar grupos de procesos del run)
perigee resume <runId>                          # reanudar reutilizando los agentes que ya terminaron
```

`run` deja la ejecución en segundo plano: cerrar la vista con Ctrl+C no la para. Con `--foreground` se queda en primer plano.

Opciones de `run` y `resume`: `--concurrency N`, `--agent-timeout MINUTES`, `--model MODEL`, `--budget TOKENS`, `--permission-mode MODE`, `--disallowed-tools RULE`, `--setting-sources LIST`, `--routes FILE` y `--dangerously-skip-permissions`.

`--concurrency`, `--model` y `--dangerously-skip-permissions` valen para todos los backends. `--permission-mode`, `--disallowed-tools` y `--setting-sources` solo afectan a `claude-cli`. El detalle de cada una está en [docs/backends.md](docs/backends.md).

Las ejecuciones se guardan en `~/.perigee/runs/<runId>/` (`journal.jsonl`, `run.json` y la salida de cada agente en `agents/`). `PERIGEE_HOME` cambia esa carpeta.

Si un agente o una ejecución fallan, [docs/failures.md](docs/failures.md) explica cada motivo.

## Backends

Un backend lanza un CLI de agentes y traduce su salida. Por defecto todos los agentes van a `claude-cli`.

| Backend | CLI | Sesión |
| --- | --- | --- |
| `claude-cli` | Claude Code (`claude`) | `claude` y después `/login`, con tu suscripción |
| `codex-cli` | Codex CLI (`codex`) | la del propio CLI |
| `opencode-cli` | OpenCode (`opencode`) | la del propio CLI |
| `antigravity-cli` | Antigravity CLI (`agy`) | el login de Google |

- Un [fichero de rutas](docs/routes.md) manda cada agente a un backend, le cambia el modelo o ejecuta sin modelo el bloque `sh` de su prompt.
- `~/.perigee/config.json` guarda la [configuración de cada backend](docs/backends.md#configuración).
- Para añadir un backend, sigue [docs/backends.md](docs/backends.md#cómo-añadir-un-backend).

## Documentación

- [docs/workflows.md](docs/workflows.md): las funciones de un workflow y las diferencias con la herramienta `Workflow`.
- [docs/routes.md](docs/routes.md): el fichero de rutas.
- [docs/backends.md](docs/backends.md): la configuración de cada backend y cómo añadir uno.
- [docs/failures.md](docs/failures.md): por qué falla un agente o una ejecución.

## Límites

Perigee no admite todavía dos funciones de la herramienta `Workflow`. Un script que las usa falla con el error `… is not supported in this version of perigee`:

- `isolation: 'worktree'` en una llamada a `agent()`.
- `workflow()`, que lanza otro workflow como subpaso.

[docs/workflows.md](docs/workflows.md) marca con «Con Perigee» las demás diferencias con la herramienta `Workflow`.

## Versiones

Desde la 1.0.0, Perigee sigue el versionado semántico. El contrato que cubre es este:

- Los comandos y sus opciones.
- Las claves de `config.json` y del fichero de rutas.
- Las variables `PERIGEE_HOME` y `PERIGEE_RUN_PID`, y las carpetas `~/.perigee` y `.perigee/`.
- Los eventos y los campos de `journal.jsonl` y de `run.json`.
- Las líneas `perigee:` de stderr y el `runId` que imprime `run`.

Un cambio que rompe algo de esa lista sube la versión mayor. Añadir un comando, una opción, una clave, un evento, un campo o un backend no rompe el contrato.

## Desarrollo

Ver [CLAUDE.md](CLAUDE.md) para los comandos de comprobación (`npm run check`, `smoke`, `mutate`, `differential`) y [docs/workflows.md](docs/workflows.md) para las funciones de los workflows.

## Contribuciones

Las aportaciones son bienvenidas.

- Si encuentras un error o echas en falta una función, abre un issue. Los [límites](#límites) de arriba son un buen punto de partida.
- Si quieres añadir un backend, [docs/backends.md](docs/backends.md#cómo-añadir-un-backend) tiene los pasos.
- Antes de una pull request grande, cuenta en un issue qué quieres cambiar.
- Una pull request tiene que pasar `npm run check`. El CI lo lanza en cada una.

Para avisar de un problema de seguridad, sigue [SECURITY.md](SECURITY.md).

## Licencia

El código y la documentación están bajo [Apache License 2.0](LICENSE). El nombre de 540 queda fuera de esa licencia, y Perigee no tiene relación con los fabricantes de las herramientas que lanza (ver [NOTICE](NOTICE)).
