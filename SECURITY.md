# Seguridad

## Cómo avisar de un problema

No abras un issue público para un problema de seguridad.

1. Usa el aviso privado de GitHub: pestaña **Security** de este repositorio, botón **Report a vulnerability**.
2. Si no puedes usar GitHub, escribe a hola@540deg.com con el asunto «Seguridad perigeo».

Cuenta qué encontraste, cómo se reproduce y qué versión de perigeo usas (`perigeo --version`). Respondemos en un plazo de cinco días laborables.

## Qué cubre

El comando `perigeo` de este repositorio.

## Qué debes saber antes de usarlo

- Un workflow es código. perigeo lo ejecuta con tus permisos, y sus agentes también actúan con ellos, así que lanza solo los que conoces.
- Un fichero de rutas es un JSON, pero una regla `"exec": true` ejecuta con `sh -c` el bloque de código del prompt de un agente. Revisa las rutas de un repositorio ajeno antes de usarlas.
- `--dangerously-skip-permissions` quita los permisos de los agentes. Úsalo solo en un entorno aislado.

## Versiones con soporte

Solo la última versión de `main` recibe correcciones.
