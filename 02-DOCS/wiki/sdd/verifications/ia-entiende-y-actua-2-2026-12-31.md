---
type: verification
title: Verification — ia-entiende-y-actua parte 2 (sitio web) — 2026-12-31
description: Pruebas y revisión de «aprender de un sitio web».
tags: [sdd, verification]
timestamp: 2026-12-31T17:00:00Z
topic: sdd
slug: ia-entiende-y-actua
---

# Parte 2: sitio web

## Pruebas
- Servidor: compila, lint sin errores; unitarias 5817/5817 y e2e `test/ia-*` 161/161 (antes de los tres retoques menores del final; después, unitarias de IA).
- Web: tsc y lint sin errores (7 avisos que ya estaban). Navegador, archivos y sitio web en computador y celular: 36/36.
- Lectura real contra `example.com` (1 página) y `docs.nestjs.com` (30 páginas, 9 s); un nombre que apunta a 127.0.0.1 se rechaza.
- No corrido: build de producción de la web y el e2e completo del servidor.

## Criterios de la ficha
- «Solo estas páginas» aprende esas y ninguna otra: `ia-sitio-web.e2e-spec.ts` (guardar y volver a leer).
- «Todo el sitio» solo lee ese dominio y muestra cuántas: `web-site.spec.ts`, `ia-sitio-web.spec.ts`.
- Dirección interna o privada se rechaza: `web-site.spec.ts`, e2e del servidor y navegador.

## Revisión (riesgo 2: cambia la base)
Tres revisores, dos vueltas. Encontraron: una página que respondía «101» trababa la lectura para todas las cuentas; la cuarta lectura a la vez fallaba; el cuerpo de una redirección no tenía tope; quitar líneas repetidas borraba precios iguales; un «<» suelto se comía texto; faltaban pruebas de dos protecciones. Todo corregido y confirmado. Los tres detalles menores de la segunda vuelta se corrigieron después, sin nueva mirada.

De paso: la comprobación de direcciones internas que ya usaban los contactos dejaba pasar formas IPv6 como `::ffff:7f00:1`; ahora solo se visita `2000::/3`.

## Cómo revertir
Revertir la PR. La columna `AiAgentFile.web` puede quedarse: nadie más la usa.
