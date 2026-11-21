# Workflows de Claude Code: guía de funcionalidades

Fuentes: la referencia oficial del motor (skill `workflow-authoring` y la descripción de la herramienta `Workflow`) y un workflow `implement` real de producción. Las referencias `implement.mjs:N` apuntan a líneas de ese workflow.

Lo que no esté en esa documentación (funciones no documentadas del motor) no está aquí.

## 1. Qué es un workflow

Un script de **JavaScript plano** (no TypeScript) que orquesta subagentes. Se lanza con la herramienta `Workflow` y corre en segundo plano. El flujo de control (bucles, condiciones, reintentos, abortar) lo decide **el código**, no un modelo: el orden y las decisiones son deterministas.

El script no tiene acceso a ficheros, git ni Node. **Todo lo que toca el mundo real lo hace un agente**: en `implement.mjs` hasta crear la rama o hacer commit es un `agent()`.

## 2. `meta`: la cabecera obligatoria

```js
export const meta = {
  name: 'implement',
  description: '…',        // sale en el diálogo de permisos
  whenToUse: '…',          // sale en la lista de workflows; implement documenta aquí todos sus args
  phases: [{ title: 'Analyze' }, { title: 'Plan review' }, …],
}
```

- Tiene que ser un **literal puro**: sin variables, sin llamadas, sin spreads y sin `${}`.
- Obligatorios: `name` y `description`. Opcionales: `whenToUse` y `phases`.
- Los títulos de `phases` deben coincidir **exactamente** con los de `phase()`. Una llamada a `phase()` sin entrada en `meta` crea su propio grupo.
- Una fase puede declarar `model` si usa un modelo distinto.

## 3. Fases y narración: `phase()` y `log()`

- `phase('Review')` solo **agrupa visualmente** los agentes que se lanzan después. No crea ninguna barrera ni sincroniza nada.
- `log('…')` escribe una línea de narración visible en el progreso. `implement.mjs` la usa para explicar cada decisión (`'Preflight passed — …'`, `'Round cap reached…'`).
- Dentro de `parallel()` o `pipeline()` hay que pasar `{ phase: 'X' }` a cada `agent()` en vez de llamar a `phase()`: es un estado global y los agentes concurrentes pueden acabar en el grupo equivocado. `implement.mjs` pasa `phase:` en todas sus llamadas.

## 4. `agent()`: la pieza central

```js
const res = await agent(prompt, {
  label: 'analyze DEMO-1234',   // nombre visible y clave en el journal
  phase: 'Analyze',
  schema: ANALYSIS_SCHEMA,     // salida estructurada y validada
  model: 'opus', effort: 'medium',
  agentType: 'researcher',     // subagente personalizado (.claude/agents/*.md)
  isolation: 'worktree',       // worktree git propio
})
```

- **Sin `schema`** devuelve el texto final del agente como string.
- **Con `schema`** el agente está obligado a llamar a una herramienta `StructuredOutput`. Si la salida no valida, reintenta. Devuelve un objeto ya validado.
- Devuelve **`null`** si el usuario salta el agente o si muere por un error de API tras los reintentos. Siempre hay que tenerlo en cuenta.
- Los subagentes reciben los mismos `CLAUDE.md` que la sesión, salvo algunos tipos integrados como `Explore` y `Plan`. Pueden usar los MCP de la sesión vía ToolSearch.
- `model` y `effort` (`low`, `medium`, `high`, `xhigh`, `max`): si se omiten, heredan los de la sesión.
- Con perigeo, un fichero de rutas (`.perigeo/routes.json` o `~/.perigeo/routes.json`) puede mandar un `agent()` a otro backend, cambiarle el modelo o ejecutar sin modelo el bloque `sh` de su prompt (`"exec": true`) según su `label`, su `phase`, su `model` o su `agentType`, sin tocar el script (ver el README). La herramienta `Workflow` de Claude Code ignora ese fichero.

### `agentType`

`implement.mjs` usa cuatro tipos propios: `researcher`, `task-implementer`, `device-launcher` y `pr-creator`. Cada rol tiene su propio prompt de sistema y sus herramientas; el script solo le pasa la tarea concreta. Se combina con `schema`.

### Modelo y effort por niveles (`implement.mjs:65`)

```js
const TIERS = {
  mechanical: { model: 'sonnet', effort: 'low' },
  standard:   { model: 'sonnet', effort: 'medium' },
  deep:       { model: 'opus',   effort: 'medium' },
}
const tier = (name) => ({ model: MODEL_OVERRIDE || TIERS[name].model, effort: EFFORT_OVERRIDE || TIERS[name].effort })
agent(prompt, { …, ...tier('deep') })
```

El coste de una ejecución deja de depender del modelo de la sesión que la lanza. `args.model` y `args.effort` suben o bajan todos los niveles a la vez.

## 5. Esquemas (JSON Schema)

Son el **contrato entre fases**. Cumplen tres funciones:

1. **Dar forma a la salida**: `required`, tipos y `additionalProperties: false`.
2. **Hacer de mini-prompt**: el `description` de cada campo es una instrucción. En `ANALYSIS_SCHEMA` (`implement.mjs:121`), `blockingQuestions` explica que solo cuentan los callejones sin salida reales y que todo lo demás es un `assumption`.
3. **Permitir decisiones en código**: `if (blockingQuestions.length) throw …`, `if (!branchInfo.onFeatureBranch) throw …`, el gate `mergeSafety >= MIN_SCORE`.

Reglas: la raíz tiene que ser `{ type: 'object', properties }` y `required` tiene que ser un subconjunto de `properties`. Un esquema imposible de cumplir lanza error en `agent()`.

`implement.mjs` define 16 esquemas, uno por tipo de agente (`ANALYSIS`, `PLAN_REVIEW`, `BRANCH`, `PREFLIGHT`, `IMPL`, `REVIEW`, `SCORED_REVIEW`, `TRIAGE`, `VERIFY`, `PR`…). Un test de contrato comprueba que mantienen los campos que leen otros programas: el esquema funciona como una API pública.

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
const planReviewPromise = agent(…plan review…)   // implement.mjs:873, sin await
// … Branch, Preflight y Rebase siguen en paralelo …
planReview = await planReviewPromise             // implement.mjs:1016, justo antes de Implement
```

Lo mismo con `deviceWarmup` (`implement.mjs:995`): el simulador arranca mientras se implementa y se revisa, y solo se espera en Verify. Los prompts tienen que acotar qué puede tocar cada agente concurrente. El de plan review dice: «edita SOLO el fichero del plan, ningún comando git de escritura».

### Composición anidada (`implement.mjs:1067`)

Cada ronda de review es un `parallel` de dos ramas:

- La review puntuada, que **encadena** un `parallel` de triage con un agente por hallazgo.
- Las dimensiones mecánicas (`types-lint`, `tests`), solo en la ronda 1.

La barrera está justificada: el resultado de la ronda necesita la nota, los veredictos y los hallazgos mecánicos a la vez.

### Límites

- Como mucho min(16, CPUs − 2) agentes a la vez por workflow; el resto se encola.
- 1000 agentes en total por ejecución.
- 4096 items por llamada a `parallel` o `pipeline`.

## 7. Control de flujo determinista

| Patrón | Cómo lo hace `implement.mjs` |
|---|---|
| Fallar pronto con causa | `throw new Error(…)` si no hay ticket, si hay `blockingQuestions`, si sigue en `master` o si el preflight detecta un permiso denegado |
| Reintento puntual | `scoredReview()` (`implement.mjs:512`): si devuelve `null`, reintenta **una** vez con el mismo label |
| Bucle acotado | `while (round < MAX_ROUNDS)`: review → triage → re-implementación → verify |
| Gate numérico | sale del bucle solo con `mergeSafety >= MIN_SCORE` y el gate en verde |
| Detección de que no converge | `prevConfirmedSig` compara los defectos de una ronda con los de la anterior |
| Ledger y dedup en código | `findingKey = file + '\|' + title` y `mergeFindings()`: la deduplicación es JS, no un agente |
| Coste decreciente | las dimensiones mecánicas corren solo en la ronda 1; desde la 2 solo lo crítico justifica otra vuelta |
| Checkpoints | commit tras cada ronda con gate verde, para no perder trabajo si la ejecución se corta |
| Liberar recursos siempre | `try { … } finally { releaseDevice() }` libera el simulador y Metro pase lo que pase |
| Nada se pierde en silencio | si un triage muere, el hallazgo pasa a "duda" y acaba en las caveats del PR |

## 8. `args`: parametrizar

`args` llega tal cual como variable global; los arrays y objetos se pasan como JSON real, no como string. `implement.mjs:46` lo normaliza para aceptar ambos casos y valida cada campo con su valor por defecto: `maxRounds`, `minScore`, `baseBranch`, `skipDevice`, `skipPr`, `planFile`, `model`, `effort`…

El mismo script sirve para lanzarlo a mano, para un orquestador (PRs apilados con `baseBranch`) y para benchmarks (`skipPr`, `planFile`).

## 9. `return`: el resultado

Lo que devuelve el script es lo que recibe quien lo lanzó. `implement.mjs:1322` devuelve la PR, el checkpoint, las métricas de la review, los hallazgos aplicados, descartados o en duda y el estado del dispositivo. Un orquestador puede distinguir «la fase de PR no corrió» de «se perdió el trabajo».

## 10. Capacidades que `implement` no usa

- **`isolation: 'worktree'`**: worktree propio por agente, autoeliminado si no cambia nada. Solo cuando varios agentes **editan en paralelo**; es caro.
- **`workflow(name | { scriptPath }, args)`**: ejecuta otro workflow como subpaso y devuelve su resultado. Un solo nivel de anidamiento; comparte límites, contador de agentes, cancelación y presupuesto con el padre.
- **`budget`**: `budget.total`, `spent()` y `remaining()` según una directiva tipo "+500k". Tope **duro**: al alcanzarlo, `agent()` lanza error. Con `budget.total` nulo, `remaining()` es `Infinity`, así que los bucles deben comprobar `budget.total`.

## 11. Resume y reproducibilidad

- Se relanza con `{ scriptPath, resumeFromRunId }`. Las llamadas a `agent()` del principio que no han cambiado devuelven el resultado cacheado al instante; desde la primera modificada se ejecuta en vivo. Mismo script y mismos args: 100 % de caché.
- Por eso **están prohibidos `Date.now()`, `Math.random()` y `new Date()` sin argumentos**. Las marcas de tiempo se pasan por `args`; la variedad se consigue variando prompt o label por índice.
- `journal.jsonl`, en el directorio de la transcripción, guarda lo que devolvió cada agente. Los labels lo identifican: por eso `implement.mjs` los cuida (otros programas los leen). Sin journal quedan los `agent-<id>.jsonl`.

## 12. Operativa

- **Workflows guardados**: un script en `.claude/workflows/` queda registrado y se lanza por nombre: `Workflow({ name: 'implement', args: { ticketId: 'DEMO-1234' } })`. También hay workflows integrados.
- **Iterar**: cada ejecución guarda el script en el directorio de la sesión. Se edita ese fichero y se relanza con `{ scriptPath }`.
- **Parar**: `TaskStop`. Antes de reanudar con resume hay que parar la ejecución anterior.
- **Ver el progreso**: `/workflows` muestra en vivo el árbol de fases, agentes y líneas de `log()`.
- **Opt-in**: Claude solo lanza un workflow si el usuario lo pide expresamente, si escribe `ultracode`, o si lo ordena un skill o comando. Con **ultracode** activado, Claude usa workflows por defecto para toda tarea sustancial.
- **Tamaño orientativo**: ajuste "Dynamic workflow size" en `/config`. Por defecto *medium*: menos de 10 agentes por workflow. Es una guía; el límite duro son los 1000 agentes.
- **MCP sin sesión interactiva**: los servidores que se autentican de forma interactiva (los de claude.ai) pueden faltar en ejecuciones sin interfaz, como cron o rutinas programadas.

## 13. Patrones de calidad documentados

- **Verificación adversarial**: N escépticos intentan **refutar** cada hallazgo; se descarta si la mayoría lo refuta.
- **Verificación con perspectivas distintas**: un ángulo por verificador (corrección, seguridad, reproducibilidad) en vez de N iguales.
- **Panel de jueces**: N propuestas independientes, jueces que puntúan y síntesis a partir de la mejor, injertando ideas de las demás.
- **Bucle hasta agotar**: buscar hasta K rondas seguidas sin nada nuevo, deduplicando contra todo lo visto, no solo contra lo confirmado.
- **Búsqueda multimodal**: buscadores en paralelo, cada uno por un ángulo distinto.
- **Crítico de completitud**: un agente final que pregunta qué ha faltado; lo que encuentra es la siguiente ronda.
- **Sin recortes silenciosos**: si se limita la cobertura (top-N, muestreo, sin reintentos), se cuenta con `log()`.

`implement.mjs` aplica una variante de la verificación adversarial: triage en paralelo por hallazgo, y un hallazgo marcado como «cambio visible no pedido» solo se puede descartar con dos motivos concretos (`enforceFlaggedDiscardGround`).

## Resumen

El script es el director de orquesta determinista; los agentes son los únicos con manos; los esquemas son los contratos entre ellos; `parallel`, `pipeline` y las promesas sueltas deciden qué se solapa; `args`, `return` y el journal lo convierten en una pieza que otros orquestadores pueden componer.
