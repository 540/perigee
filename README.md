# Perigee

Perigee ejecuta workflows de Claude Code (los scripts `.mjs` de la herramienta `Workflow`) fuera de una sesión de Claude Code. Lanza cada `agent()` del script como un proceso independiente de un CLI de agentes: Claude Code, Codex, OpenCode o Antigravity. El estado de cada ejecución queda en disco para seguirla, pararla y reanudarla.

El comando y el paquete se llaman `perigeo`.

## Requisitos

- Node 24 o superior.
- El CLI de cada backend que use la ejecución, en el `PATH` y con sesión iniciada. Sin fichero de rutas, todos los agentes van a `claude-cli`, así que no hace falta instalar los demás. La tabla de [Backends](#backends) dice qué CLI pide cada uno.
- Los plugins y agentes que use el workflow, instalados en tu Claude Code igual que si lo lanzaras con la herramienta `Workflow`.

## Instalación

```bash
git clone https://github.com/540/perigee.git
cd perigee
npm install   # instala dependencias y compila a dist/
npm link      # deja el comando perigeo en el PATH
```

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

`--concurrency`, `--model` y `--dangerously-skip-permissions` valen para todos los backends. `--permission-mode`, `--disallowed-tools` y `--setting-sources` solo afectan a `claude-cli`. El detalle de cada una está en [docs/backends.md](docs/backends.md).

Las ejecuciones se guardan en `~/.perigeo/runs/<runId>/` (`journal.jsonl`, `run.json` y la salida de cada agente en `agents/`). `PERIGEO_HOME` cambia esa carpeta.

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
- `~/.perigeo/config.json` guarda la [configuración de cada backend](docs/backends.md#configuración).
- Para añadir un backend, sigue [docs/backends.md](docs/backends.md#cómo-añadir-un-backend).

## Documentación

- [docs/workflows.md](docs/workflows.md): las funciones de un workflow y las diferencias con la herramienta `Workflow`.
- [docs/routes.md](docs/routes.md): el fichero de rutas.
- [docs/backends.md](docs/backends.md): la configuración de cada backend y cómo añadir uno.
- [docs/failures.md](docs/failures.md): por qué falla un agente o una ejecución.

## Límites

Perigee no admite todavía dos funciones de la herramienta `Workflow`. Un script que las usa falla con el error `… is not supported in this version of perigeo`:

- `isolation: 'worktree'` en una llamada a `agent()`.
- `workflow()`, que lanza otro workflow como subpaso.

[docs/workflows.md](docs/workflows.md) marca con «Con Perigee» las demás diferencias con la herramienta `Workflow`.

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
