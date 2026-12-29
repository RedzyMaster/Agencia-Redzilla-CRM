---
author: RedzyMaster
branch: fix/pruebas-rotas
status: in-progress
---
# Pruebas que fallaban en `desarrollo` (colas, ventana de 24 h y tono)

## Intent
Las pruebas fallaban en `desarrollo` sin que ningún cambio las tocara, y así no se podían pasar limpios los controles antes de una PR (regla 2).

## Causas
1. **Backend** (`ia-mientras-responde`, `preguntas-botones`, `sin-responder`): no era el `.env`. Con `META_APP_SECRET` vacío, `BOLD_SANDBOX=false` o webhooks sin firma, las 11 pasan. Las colas de BullMQ usaban el prefijo fijo `redzy`: cualquier otra API encendida en el mismo Redis recogía los trabajos de la prueba. Solo la cola de difusiones estaba aislada.
2. **`compositor.spec.ts` (asesor)**: la prueba dependía de la edad de los datos de demostración. Con la ventana de 24 h cerrada no hay caja de escribir, y eso es correcto.
3. **`silenciar-favoritos.spec.ts` (tono)**: el clic en la esquina (5, 5) de `main` caía fuera desde que esa esquina es curva (cc160e80). Fallaba en los tres anchos de escritorio, no solo en 1366.

La aplicación se comportaba bien en los tres casos.

## Scope
- Dentro: prefijo de colas configurable (`QUEUE_PREFIX`, por defecto `redzy`, nada cambia en producción), prefijo propio en cada archivo e2e y arreglo de las dos pruebas de pantalla.
- Fuera: el resto de pruebas que dependan de la edad de los datos.

## Checklist
- [ ] Las 7 del backend pasan con otra API encendida en el mismo Redis
- [ ] `compositor.spec.ts` y `silenciar-favoritos.spec.ts` pasan en los seis anchos
- [ ] Controles de la regla 2

## Evidence
