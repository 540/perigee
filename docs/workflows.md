# Workflows de Claude Code: guía de funcionalidades

Fuente: la referencia oficial del motor (skill `workflow-authoring` y la descripción de la herramienta `Workflow`). Los ejemplos son genéricos.

Lo que no esté en esa documentación (funciones no documentadas del motor) no está aquí. Perigee ejecuta estos mismos scripts: cada diferencia con la herramienta `Workflow` va marcada con «Con Perigee».

## 1. Qué es un workflow

Un script de **JavaScript plano** (no TypeScript) que orquesta subagentes. Se lanza con la herramienta `Workflow` y corre en segundo plano. El flujo de control (bucles, condiciones, reintentos, abortar) lo decide **el código**, no un modelo: el orden y las decisiones son deterministas.

El script no tiene acceso a ficheros, git ni Node. **Todo lo que toca el mundo real lo hace un agente**: en un workflow que implementa un ticket, hasta crear la rama o hacer commit es un `agent()`.

## 2. `meta`: la cabecera obligatoria

```js
export const meta = {
  name: 'implement',
  description: '…',        // sale en el diálogo de permisos
  whenToUse: '…',          // sale en la lista de workflows; buen sitio para documentar los args
  phases: [{ title: 'Analyze' }, { title: 'Implement' }, …],
}
```

- Tiene que ser un **literal puro**: sin variables, sin llamadas, sin spreads y sin `${}`.
- Obligatorios: `name` y `description`. Opcionales: `whenToUse` y `phases`.
- Los títulos de `phases` deben coincidir **exactamente** con los de `phase()`. Una llamada a `phase()` sin entrada en `meta` crea su propio grupo.
- Una fase puede declarar `model` si usa un modelo distinto.

## 3. Fases y narración: `phase()` y `log()`

- `phase('Review')` solo **agrupa visualmente** los agentes que se lanzan después. No crea ninguna barrera ni sincroniza nada.
- `log('…')` escribe una línea de narración visible en el progreso. Sirve para explicar cada decisión del script (`'Preflight passed'`, `'Round cap reached'`).
- Dentro de `parallel()` o `pipeline()` hay que pasar `{ phase: 'X' }` a cada `agent()` en vez de llamar a `phase()`: es un estado global y los agentes concurrentes pueden acabar en el grupo equivocado. Lo más simple es pasar `phase:` en todas las llamadas.

## 4. `agent()`: la pieza central

```js
const res = await agent(prompt, {
  label: 'analyze DEMO-1234',   // nombre visible y clave en el journal
  phase: 'Analyze',
  schema: ANALYSIS_SCHEMA,     // salida estructurada y validada
  model: 'opus', effort: 'medium',
  agentType: 'code-reader',    // subagente personalizado (.claude/agents/*.md)
  isolation: 'worktree',       // worktree git propio (Perigee no lo admite: ver la sección 10)
})
```

- **Sin `schema`** devuelve el texto final del agente como string.
- **Con `schema`** el agente está obligado a llamar a una herramienta `StructuredOutput`. Si la salida no valida, reintenta. Devuelve un objeto ya validado.
- Devuelve **`null`** si el usuario salta el agente o si muere por un error de API tras los reintentos. Siempre hay que tenerlo en cuenta.
- Los subagentes reciben los mismos `CLAUDE.md` que la sesión, salvo algunos tipos integrados como `Explore` y `Plan`. Pueden usar los MCP de la sesión vía ToolSearch.
- `model` y `effort` (`low`, `medium`, `high`, `xhigh`, `max`): si se omiten, heredan los de la sesión.
- Con Perigee, un fichero de rutas (`.perigee/routes.json` o `~/.perigee/routes.json`) puede mandar un `agent()` a otro backend, cambiarle el modelo o ejecutar sin modelo el bloque `sh` de su prompt (`"exec": true`) según su `label`, su `phase`, su `model` o su `agentType`, sin tocar el script (ver el README). La herramienta `Workflow` de Claude Code ignora ese fichero.

### `agentType`

Nombra un subagente personalizado de `.claude/agents/`: por ejemplo, un `code-reader` que solo lee o un `changelog-writer` que solo escribe las notas de la versión. Cada rol tiene su propio prompt de sistema y sus herramientas; el script solo le pasa la tarea concreta. Se combina con `schema`.

### Modelo y effort por niveles

Un patrón útil es dar nombre a unos pocos niveles y elegir uno en cada llamada:

```js
const TIERS = {
  mechanical: { model: 'sonnet', effort: 'low' },
  standard: { model: 'sonnet', effort: 'medium' },
  deep: { model: 'opus', effort: 'medium' },
}
const tier = (name) => ({ model: args.model || TIERS[name].model, effort: args.effort || TIERS[name].effort })
agent(prompt, { …, ...tier('deep') })
```

El coste de una ejecución deja de depender del modelo de la sesión que la lanza. `args.model` y `args.effort` suben o bajan todos los niveles a la vez.

## 5. Esquemas (JSON Schema)

Son el **contrato entre fases**. Cumplen tres funciones:

1. **Dar forma a la salida**: `required`, tipos y `additionalProperties: false`.
2. **Hacer de mini-prompt**: el `description` de cada campo es una instrucción. En un esquema de análisis, la descripción de `blockingQuestions` puede decir que solo cuentan los callejones sin salida reales y que todo lo demás es una suposición.
3. **Permitir decisiones en código**: `if (analysis.blockingQuestions.length) throw …`, `if (review.score < MIN_SCORE) …`.

Reglas: la raíz tiene que ser `{ type: 'object', properties }` y `required` tiene que ser un subconjunto de `properties`. Un esquema imposible de cumplir lanza error en `agent()`.

Cuando otros programas leen la salida de un workflow, sus esquemas funcionan como una API pública. Un test de contrato puede comprobar que mantienen los campos que esos programas leen.

## 6. Concurrencia

### `parallel(thunks)`: barrera

```js
const [a, b] = await parallel([() => agent(…), () => agent(…)])
```

- Espera a que terminen **todos**.
- Nunca rechaza: un thunk que falla da `null`, así que hay que filtrar con `.filter(Boolean)`.
- Solo cuando hacen falta **todos los resultados juntos**: deduplicar, decidir con el conjunto, salir antes si no hay nada.

### `pipeline(items, stage1, stage2, …)`: el modo por defecto

- Cada item recorre las etapas **por su cuenta, sin barrera**. El item A puede estar en la etapa 3 mientras el B sigue en la 1.
- Cada etapa recibe `(prevResult, originalItem, index)`.
- Si una etapa lanza una excepción, ese item queda en `null` y se salta el resto de etapas.
- Transformaciones como aplanar o filtrar van dentro de una etapa; no justifican una barrera.

### Promesas sin `await`: trabajo en segundo plano

```js
const planReviewPromise = agent(…revisión del plan…)   // sin await
// … las fases siguientes corren mientras tanto …
const planReview = await planReviewPromise             // justo antes de usar el resultado
```

Sirve también para preparar un recurso lento, como un entorno de pruebas, mientras otros agentes trabajan. Los prompts tienen que acotar qué puede tocar cada agente concurrente. El de una revisión de plan puede decir: «edita solo el fichero del plan, ningún comando git de escritura».

### Composición anidada

Un `parallel` puede tener ramas que encadenan otro `parallel`. Por ejemplo, una ronda de revisión con dos ramas:

- Una revisión que **encadena** un `parallel` con un agente por hallazgo.
- Las comprobaciones mecánicas (tipos, lint y tests).

La barrera está justificada cuando el resultado de la ronda necesita todo a la vez.

### Límites

- En la herramienta `Workflow`, como mucho min(16, CPUs − 2) agentes a la vez por workflow; el resto se encola.
- 1000 agentes en total por ejecución.
- 4096 items por llamada a `parallel` o `pipeline`.
- Con Perigee, el máximo no depende de las CPUs: `maxConcurrency` limita a todos los agentes juntos (16 por defecto) y cada backend tiene su `concurrency` (6 por defecto). `--concurrency` cambia el de los backends y `config.json` cambia los dos.

## 7. Control de flujo determinista

| Patrón | Ejemplo |
|---|---|
| Fallar pronto con causa | `throw new Error(…)` si falta un argumento, si el análisis deja preguntas bloqueantes o si una comprobación previa falla |
| Reintento puntual | si `agent()` devuelve `null`, reintentar **una** vez con el mismo label |
| Bucle acotado | `while (round < MAX_ROUNDS)`: revisar → corregir → verificar |
| Gate numérico | salir del bucle solo cuando la nota de la revisión llega a un mínimo |
| Detección de que no converge | comparar los defectos de una ronda con los de la anterior y parar si son los mismos |
| Deduplicar en código | una clave por hallazgo (`file + '\|' + title`) y un `Map`: la deduplicación es JS, no un agente |
| Coste decreciente | las comprobaciones mecánicas corren solo en la primera ronda |
| Checkpoints | commit tras cada ronda en verde, para no perder trabajo si la ejecución se corta |
| Liberar recursos siempre | `try { … } finally { … }` con un agente que libera lo que otro reservó |
| Nada se pierde en silencio | si el agente que valora un hallazgo muere, el hallazgo queda como duda y sale en el resultado |

## 8. `args`: parametrizar

`args` llega tal cual como variable global; los arrays y objetos se pasan como JSON real, no como string. Conviene normalizarlo al principio del script, para aceptar también un string JSON, y dar a cada campo su valor por defecto.

Con opciones como `baseBranch` o `skipPr`, el mismo script sirve para lanzarlo a mano, para un orquestador y para benchmarks. Con Perigee, `args` es el JSON de `--args`.

## 9. `return`: el resultado

Lo que devuelve el script es lo que recibe quien lo lanzó. Conviene devolver un objeto con lo que el lanzador necesita para decidir: qué se hizo, qué quedó en duda y qué fase no corrió. Así un orquestador puede distinguir «la fase de PR no corrió» de «se perdió el trabajo».

## 10. Otras capacidades

- **`isolation: 'worktree'`**: worktree propio por agente, autoeliminado si no cambia nada. Solo cuando varios agentes **editan en paralelo**; es caro. Con Perigee: no está admitido todavía y `agent()` lanza un error.
- **`workflow(name | { scriptPath }, args)`**: ejecuta otro workflow como subpaso y devuelve su resultado. Un solo nivel de anidamiento; comparte límites, contador de agentes, cancelación y presupuesto con el padre. Con Perigee: no está admitido todavía y la llamada lanza un error.
- **`budget`**: `budget.total`, `spent()` y `remaining()` según una directiva tipo "+500k". Tope **duro**: al alcanzarlo, `agent()` lanza error. Con `budget.total` nulo, `remaining()` es `Infinity`, así que los bucles deben comprobar `budget.total`. Con Perigee, `--budget` fija el total.

## 11. Resume y reproducibilidad

- Se relanza con `{ scriptPath, resumeFromRunId }`. Las llamadas a `agent()` del principio que no han cambiado devuelven el resultado cacheado al instante; desde la primera modificada se ejecuta en vivo. Mismo script y mismos args: 100 % de caché.
- Por eso **están prohibidos `Date.now()`, `Math.random()` y `new Date()` sin argumentos**. Las marcas de tiempo se pasan por `args`; la variedad se consigue variando prompt o label por índice.
- `journal.jsonl`, en el directorio de la transcripción, guarda lo que devolvió cada agente. Los labels lo identifican: conviene mantenerlos estables si otros programas los leen. Sin journal quedan los `agent-<id>.jsonl`.
- Con Perigee se reanuda con `perigee resume <runId>`, y el journal está en `~/.perigee/runs/<runId>/journal.jsonl`.

## 12. Operativa

- **Workflows guardados**: un script en `.claude/workflows/` queda registrado y se lanza por nombre: `Workflow({ name: 'implement', args: { ticketId: 'DEMO-1234' } })`. También hay workflows integrados.
- **Iterar**: cada ejecución guarda el script en el directorio de la sesión. Se edita ese fichero y se relanza con `{ scriptPath }`.
- **Parar**: `TaskStop`. Antes de reanudar con resume hay que parar la ejecución anterior.
- **Ver el progreso**: `/workflows` muestra en vivo el árbol de fases, agentes y líneas de `log()`.
- **Opt-in**: Claude solo lanza un workflow si el usuario lo pide expresamente, si escribe `ultracode`, o si lo ordena un skill o comando. Con **ultracode** activado, Claude usa workflows por defecto para toda tarea sustancial.
- **Tamaño orientativo**: ajuste "Dynamic workflow size" en `/config`. Por defecto *medium*: menos de 10 agentes por workflow. Es una guía; el límite duro son los 1000 agentes.
- **MCP sin sesión interactiva**: los servidores que se autentican de forma interactiva (los de claude.ai) pueden faltar en ejecuciones sin interfaz, como cron o rutinas programadas.
- **Con Perigee**, la operativa va por comandos: `perigee run <nombre o ruta>` lanza, `perigee watch <runId>` muestra el progreso, `perigee stop <runId>` para y `perigee runs` lista las ejecuciones. El opt-in, `ultracode` y el tamaño orientativo son de Claude Code y no aplican.

## 13. Patrones de calidad documentados

- **Verificación adversarial**: N escépticos intentan **refutar** cada hallazgo; se descarta si la mayoría lo refuta.
- **Verificación con perspectivas distintas**: un ángulo por verificador (corrección, seguridad, reproducibilidad) en vez de N iguales.
- **Panel de jueces**: N propuestas independientes, jueces que puntúan y síntesis a partir de la mejor, injertando ideas de las demás.
- **Bucle hasta agotar**: buscar hasta K rondas seguidas sin nada nuevo, deduplicando contra todo lo visto, no solo contra lo confirmado.
- **Búsqueda multimodal**: buscadores en paralelo, cada uno por un ángulo distinto.
- **Crítico de completitud**: un agente final que pregunta qué ha faltado; lo que encuentra es la siguiente ronda.
- **Sin recortes silenciosos**: si se limita la cobertura (top-N, muestreo, sin reintentos), se cuenta con `log()`.

Una variante de la verificación adversarial es valorar cada hallazgo en paralelo, con un agente por hallazgo, y exigir un motivo concreto para descartar los más delicados.

## Resumen

El script es el director de orquesta determinista; los agentes son los únicos con manos; los esquemas son los contratos entre ellos; `parallel`, `pipeline` y las promesas sueltas deciden qué se solapa; `args`, `return` y el journal lo convierten en una pieza que otros orquestadores pueden componer.
