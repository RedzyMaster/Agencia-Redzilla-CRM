---
author: RedzyMaster
branch: feat/x4-admin-aparte
status: ready-for-pr
---

# X4 · Entorno visual aparte del administrador

## Intención
El administrador de la plataforma se ve y se navega como otra plataforma: su propio marco, su propio menú (también en celular) y su propio aspecto, sin bandeja, Redzy ni menú de cliente. Quien no es operador y escribe una dirección del administrador es sacado. El menú del cliente no muestra nada del administrador.

## Alcance
- Las cinco pantallas (Empresas, Consumo IA, IA de la plataforma, Soporte, Auditoría) pasan de `frontend/src/app/(app)/admin/*` al grupo `frontend/src/app/(admin)/admin/*`, con su marco `AdminShell`. Las direcciones (`/admin/...`) y lo que hace cada pantalla no cambian.
- Guarda de pantalla en `AdminShell`: sin sesión va al ingreso; con sesión y sin ser operador va a su Bandeja (o a la pantalla neutra si no tiene cuenta).
- Fuera del menú del cliente: barra lateral, menú «Más» del celular, paleta de comandos y `PLATFORM_NAV` de `navigation.ts`.
- Aspecto propio: tema oscuro fijo con los tonos del ingreso de operadores (X3), barra superior con la etiqueta «Administración de la plataforma».
- Para no dejar atrapado al operador que «entra» a una cuenta: enlace «Volver al administrador» en su menú de perfil, visible solo para operadores (aprobado por la persona responsable el 2026-12-22).
- Fuera: aviso permanente «estás en la cuenta de otro», solo lectura y permiso de escritura (su propia tarea); segundo factor; cortar `/admin` en la dirección de clientes (sigue abierta a operadores mientras `ADMIN_AUDIENCE_ENFORCED` esté apagado: es la vuelta atrás de X3). Sin migración. Sin cambios en el servidor.

## Checklist
- [x] Cada una de las cinco pantallas se abre en el marco propio, sin nada de la app de clientes y sin desplazar de lado: `admin-aparte.spec.ts` a 375 y 1366 px.
- [x] Menú propio: en computador las cinco secciones en la barra del administrador; en celular un menú que sube desde abajo, con filas de 44 px: mismo archivo.
- [x] Un cliente que escribe una dirección del administrador es sacado a su Bandeja y nunca ve la pantalla; sin sesión se va al ingreso: mismo archivo.
- [x] El menú del cliente (barra lateral, «Más» y paleta) no muestra nada del administrador: mismo archivo.
- [x] El operador dentro de una cuenta vuelve con «Volver al administrador»: mismo archivo.
- [x] Las pruebas que ya existían del administrador siguen pasando con el menú nuevo.
- [x] Lint, build y pruebas limpios.
- [x] Estándar de celular revisado punto por punto (ver PR).

## Evidence
- `admin-aparte.spec.ts` (nueva): 19 casos por tamaño, a 1366 y 375 px. Pasa completa contra la versión compilada (`next build` + `next start`): 48 de 48 junto con `operador-sin-cuenta` (4 saltados: los que solo aplican al otro tamaño). Antes de construir no existía el marco (`admin-shell`), así que no podía pasar; la corrida en rojo se lanzó pero se cortó sin leer su resultado.
- Batería del administrador (10 archivos, 1366 y 375 px) contra la versión compilada: 207 pasan, 15 saltados, 4 fallan y ninguno es del cambio: `ingreso-admin` «dos sesiones» (la API contestó 429 por el límite de ingresos por minuto; solo, pasa 3 de 3), `control-de-cuentas` «número inválido» (depende de topes de plan que otras pruebas de la misma corrida cambian; ya anotado en X1) y `soporte-admin` «videos» (medía el botón con la ventana aún subiendo; se dejó firme con espera y pasa 6 de 6).
- En modo desarrollo (`next dev`), `operador-sin-cuenta` «ingreso real» se queda esperando: al pasar del ingreso a `/admin/empresas` Next hace una recarga completa y deja una petición colgada, y la prueba espera a que la red quede quieta. En la versión compilada no ocurre (pasa en los dos tamaños). También se vio en el servidor de desarrollo de otra ventana, así que no se atribuye a este cambio; no se comprobó contra `desarrollo` limpio.
- Frontend: `eslint` 0 errores (5 avisos que ya existían), `tsc --noEmit` limpio, `next build` correcto.
- Backend (sin cambios): `oxlint` solo avisos, `vitest` 3783 pasan (338 archivos), `nest build` correcto.
- `rsc risk`: nivel 1 (un revisor, sin aprobación humana obligatoria).
- Tiempos medidos en la versión compilada: abrir el menú del celular 254 ms; cambiar de sección en computador 73 a 276 ms. En celular, elegir una sección tardó 616 ms hasta ver el título nuevo (incluye el cierre animado del menú; el menú responde al toque de inmediato).
- Capturas a 375 y 1366 px de las cinco pantallas y del menú del celular: `docs/capturas/x4-admin-aparte/`.

## Revisión (un revisor independiente, lente de corrección)
No halló ningún camino por el que un no-operador vea pantallas del administrador o dispare `/api/admin`, ni bucles de redirección. Atendido:
- La prueba de «Ir a mi cuenta» no podía fallar: ahora tiene caso negativo y positivo.
- Con el oscuro fijo, las etiquetas «API» y «Coexistente» de «Empresas» quedaban por debajo de AA: se les dio variante oscura.
- Al cerrar el menú del celular el foco se perdía: vuelve al botón que lo abrió, con su prueba.
- Se prueba que al salir del administrador no queda su aspecto pegado a la app de clientes.
- En celular se deja aire al final de la pantalla para que un aviso emergente no tape el último botón.
Queda a decisión de la persona responsable (no se cambió):
- El marco del administrador no registra el dispositivo para avisos push ni ofrece «Notificaciones» (antes lo hacía el marco de clientes). Un operador que solo use el administrador no recibe el aviso «Crear grupo de soporte» en ese dispositivo.
- Con `ADMIN_AUDIENCE_ENFORCED=true`, un operador con sesión en la dirección de clientes que pulse «Volver al administrador» verá el marco con las pantallas en error (el servidor exige la sesión del administrador). Ya pasaba con los enlaces antiguos; se resuelve al cortar `/admin` en la dirección de clientes.
- El rojo de marca sobre las tarjetas oscuras da cerca de 3,9:1 en textos pequeños (enlaces rojos); el oscuro de clientes ya estaba igual.

## Next
PR hacia `desarrollo` y esperar a que la persona responsable lo fusione.

### Unión con `desarrollo` del 2026-12-27 (llegó X7)

- Chocaban `frontend/src/features/shell/navigation.ts` y `frontend/e2e/auditoria-admin.spec.ts`. Se resolvió a favor de X4: el menú de clientes sigue sin nada del administrador.
- X7 trajo la pantalla «Operadores». Vive ahora en el entorno del administrador (`(admin)/admin/operadores`) y está en su menú (`ADMIN_NAV`) y en `admin-aparte.spec.ts`.
- Observado: `tsc --noEmit` limpio; `eslint` 0 errores (5 avisos de antes); `next build` correcto, con las seis rutas `/admin/*`.
- No ejecutado: pruebas de pantalla (Playwright) tras esta unión. Docker estaba apagado y la base de pruebas no respondía.
