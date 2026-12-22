---
author: RedzyMaster
branch: feat/x4-admin-aparte
status: in-progress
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
- [ ] Cada una de las cinco pantallas se abre en el marco propio, sin nada de la app de clientes y sin desplazar de lado: `admin-aparte.spec.ts` a 375 y 1366 px.
- [ ] Menú propio: en computador las cinco secciones en la barra del administrador; en celular un menú que sube desde abajo, con filas de 44 px: mismo archivo.
- [ ] Un cliente que escribe una dirección del administrador es sacado a su Bandeja y nunca ve la pantalla; sin sesión se va al ingreso: mismo archivo.
- [ ] El menú del cliente (barra lateral, «Más» y paleta) no muestra nada del administrador: mismo archivo.
- [ ] El operador dentro de una cuenta vuelve con «Volver al administrador»: mismo archivo.
- [ ] Las pruebas que ya existían del administrador siguen pasando con el menú nuevo.
- [ ] Lint, build y pruebas limpios.
- [ ] Estándar de celular revisado punto por punto (ver PR).

## Evidence

## Next
Escribir `admin-aparte.spec.ts`, verla fallar y construir `AdminShell`.
