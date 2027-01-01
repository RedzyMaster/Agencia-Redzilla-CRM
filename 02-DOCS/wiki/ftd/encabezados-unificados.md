---
type: feature
title: Encabezados — todas las páginas empiezan igual
description: Un solo encabezado (cuenta y sección, título negro y rojo, acciones a la derecha) y un solo bloque oscuro con Redzy para todo el CRM, menos la Bandeja.
tags: [ftd, identidad, encabezado]
author: RedzyMaster
branch: feat/encabezados-unificados
status: done
timestamp: 2027-01-01T16:30:00Z
---

# Encabezados unificados

**Intención:** que todas las páginas tengan la misma identidad, tomando como modelo el Resumen (captura de la persona responsable).
**Alcance:** lo de arriba de cada página. La Bandeja se queda como está. Sin cambios en el servidor.

## El estándar
1. **Encabezado** (`features/shell/components/encabezado.tsx`): cuenta · sección en pequeño; título con la última parte en el color de la marca; botones a la derecha (en celular, debajo). Una línea de ayuda solo si enseña algo.
2. **Páginas de adentro** (crear, editar, detalle): en lugar de la cuenta va el camino de vuelta.
3. **Pestañas**, si hay, justo debajo del título, con raya del color de la marca.
4. **Bloque oscuro con Redzy** (`Heroe`), solo donde aporta: texto a la izquierda, Redzy a la derecha. No va donde empuja una lista o un tablero.
5. El fondo de la página es el mismo en todas.

Una página nueva usa `Encabezado`; no se escribe un `<h1>` propio. `frontend/e2e/encabezados.spec.ts` lo comprueba.

## Lista
- [x] Un solo componente; se retiran los cuatro que había.
- [x] Resumen, Contactos, ficha del contacto, Embudo, Seguimientos, Difusiones, Automatizaciones, Secuencias, Redzy, Informes, Ajustes, Perfil, Suscripción y Ayuda.
- [x] Panel de la plataforma: Empresas, Consumo de IA, IA de la plataforma, Soporte, Auditoría y Operadores.
- [x] Perfil, Suscripción y Ayuda: el título va antes de las pestañas.
- [x] Pruebas de las páginas tocadas.

## Evidencia (2027-01-01, sobre 56092685 más esta rama)
- Nueva `encabezados.spec.ts`: pasa en los seis anchos; la de la ficha, a 1440 y 390 px. En `desarrollo` sin el cambio falla en cuatro de sus cinco pruebas; la quinta es la bandeja, que no cambia.
- Tipos sin errores, lint sin errores (2 avisos que ya estaban) y la web compila.
- 59 archivos de prueba a 1440 y 390 px. Lo que falla también falla en `desarrollo`: `automatizaciones-nombres`, `difusiones-lista`, `difusiones-enviar` (celular), `ia-plataforma` (tope diario), `listas-etiquetas` y `plantillas-gestion` (permiso).
- `canales` e `informes-basicos` (tiempo menor a 400 ms) fallan a veces, también en `desarrollo`; `canales` pasó completo al repetirlo solo.
- Seguridad: no cambia permisos, datos ni rutas.

**No ejecutado:** batería completa de Playwright, revisor aparte y pruebas del servidor (no se tocó).
**Cómo volver atrás:** revertir el commit; no hay migraciones.
