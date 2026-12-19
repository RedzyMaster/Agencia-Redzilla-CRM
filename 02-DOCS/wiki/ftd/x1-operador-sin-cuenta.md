---
author: RedzyMaster
branch: feat/x1-admin-aparte
status: ready-for-pr
---

# X1 · Operador sin cuenta propia

## Intención
Un operador de la plataforma que no es miembro de ninguna cuenta entra directo al administrador: sin cuenta de cliente activa, sin pasar por la Bandeja, sin errores ni rebotes. Quien sí tiene cuenta propia sigue entrando a su Bandeja.

## Alcance
- La cuenta activa solo se elige entre las propias (sin `porOperador`); una ajena solo queda activa si se eligió con «Entrar» y motivo en esta sesión. Una ajena guardada de otra visita ya no se reactiva sola.
- `destinoDeEntrada`: Bandeja solo con cuenta propia; si no, administrador. Los conteos de la Bandeja en el ingreso solo se piden con cuenta propia.
- Fuera: la separación completa (dirección, cookie y aspecto propios) es X3 a X7. Sin migración. Sin cambios en el servidor.
- Consecuencia visible: sin cuenta activa, la barra lateral no muestra el selector de cuentas; el operador entra por «Empresas → Entrar» (con motivo).

## Checklist
- [x] Regla de destino de entrada: `operador-sin-cuenta.spec.ts` (sin navegador).
- [x] Cuenta activa nunca ajena por defecto, y la elegida con «Entrar» se conserva: mismo archivo.
- [x] Operador sin cuenta propia aterriza en `/admin/empresas`, sin 403 ni paso por `/bandeja`: e2e a 375 y 1366 px.
- [x] Quien tiene cuenta propia sigue a la Bandeja: e2e a 375 y 1366 px.
- [x] Lint, build y pruebas limpios.
- [x] Estándar de celular revisado (ver PR).
- [ ] Aprobación humana antes de fusionar (toca el ingreso).

## Evidence
- Sin el arreglo, 3 de las 7 pruebas de `operador-sin-cuenta` fallan (destino, cuenta activa, ingreso real); con el arreglo pasan las 14 (7 × 2 anchos: 1366 y 375).
- Frontend: `lint` 0 errores (5 avisos que ya existían), `tsc --noEmit` limpio, `build` correcto.
- Backend (sin cambios): `lint` solo avisos, `test` 3632 pasan.
- `auditoria-admin` «selector de cuenta»: se ajustó porque daba por hecho que la primera cuenta de la lista quedaba activa; ahora entra primero por «Empresas → Entrar». Pasa a 1366 px.
- Captura 375 px del operador en «Empresas»: tarjetas, sin errores, sin desplazamiento de lado.
- Fallos que no son de este cambio: `ingreso-google` (necesita el «Google falso» en la API, no configurado en esta base), `auditoria-admin` «Auditoría en el menú» a 375 px (nombre viejo del botón «Perfil y más secciones»; el real es «Más secciones y perfil») y `control-de-cuentas` «número inválido» a 1366 px (depende de topes de plan que otras corridas cambian).

## Next
PR hacia `desarrollo` y esperar la aprobación de la persona responsable.

## Revisión (3 revisores independientes: corrección, seguridad, pruebas)
Hallazgos atendidos en un segundo commit, sin bloqueos pendientes:
- Cerrar sesión (`clear()`) no vaciaba la cuenta activa: una ajena abierta con «Entrar» podía pasar a la siguiente persona de la pestaña. Corregido y con prueba.
- `clave-nueva-form.tsx` seguía contando todas las cuentas para decidir el destino: ahora usa `destinoDeEntrada`.
- `client.ts`: si caduca el permiso de «Entrar» y no hay cuenta propia, la ajena vencida ya no queda activa.
- Pruebas: se cubre la cuenta guardada de otra visita (propia sí, ajena no) y el cierre de sesión; el desplazamiento de lado se mide exacto (0), no «hasta 15 px».
- Quedan como notas menores sin cambio: el `/inicio` del regex del gerente es el destino de primeros pasos (U10); el `toHaveURL` repetido en `auditoria-admin` ya existía.
- Los revisores vieron el primer commit; las correcciones del segundo las revisó quien escribe y los controles (19 pruebas, lint, tipos).
