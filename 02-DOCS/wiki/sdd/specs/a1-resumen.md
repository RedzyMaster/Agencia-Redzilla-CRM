# A1 · Resumen útil (plan Básico)

Estado: orden general aprobado por la persona responsable (2026-12-29). Corregido el mismo día contra el código: **falta que confirme esta versión**.

## Para quién

Negocio en plan Básico: 1 WhatsApp, 3 personas, bandeja, contactos, difusiones, IA y Redzy. Reemplaza a su WhatsApp de siempre. Usa mucho el celular.

## Regla principal

El Resumen sirve para actuar hoy. **Lo que ya existe se reutiliza o se enlaza, no se vuelve a construir.**

## Lo que ya existe (revisado en origin/desarrollo, hasta el PR 377)

- Informes: periodo Hoy / 7 / 30 días, cifras, etiquetas del sistema, bloque «Lo que hicieron la IA y Redzy», equipo, volumen diario y fuentes.
- Redzy asistente: ya responde «Cómo va el día», «Sin responder» (quien más espera primero), informe de la semana y actividad del equipo (`redzy-consultas.service.ts`, `sugeridas.ts`). PR 375, pendiente la prueba con IA real.
- Preguntas que la IA no supo responder: ya tienen pantalla (`ai-agent/components/preguntas-card.tsx`).
- Difusiones: la lista ya muestra entregados y respondieron (`broadcasts/components/fila-difusion.tsx`).
- Plantillas rechazadas con motivo y estado del canal: ya se ven en Configuración.
- Primeros pasos en el Resumen. El recorrido apunta a menús, no a bloques del Resumen.
- No existe un aviso diario por celular.

## Apariencia

Fondo claro (blanco) como el resto del CRM, menú lateral oscuro, rojo de marca solo para lo urgente y el botón principal. El saludo deja de ser una caja negra con foto de fondo recargado y pasa a tarjeta clara con Redzy sin fondo. El modo oscuro debe seguir viéndose bien.

## Redzy por situación

Siempre el peluche oficial (rojo, panza crema, mismos ojos y proporciones). Nunca dibujado a mano. Las poses actuales no se reemplazan.

| Situación | Pose | Estado |
|---|---|---|
| Saludo de un día tranquilo | saluda | existe (`public/redzy/`) |
| Hay clientes esperando | atiende | existe |
| Todo al día | celebra | existe |
| Señalar lo que hay que mirar | guía | existe solo en `02-DOCS/.../etapa-01/redzy/` |
| La ventana de 24 h se cierra | con un reloj de arena | nueva |
| A qué hora te escriben | con una lupa | nueva |
| Última difusión | con un megáfono | nueva |
| Preguntas sin responder | estudiando una libreta | nueva |
| WhatsApp desconectado | con un cable suelto | nueva |

Cada pose va en un solo bloque y en la primera vista del celular hay un solo Redzy.

## Bloques (celular primero)

1. **Saludo con Redzy:** lo más urgente en una frase, según reglas sobre los datos (sin gastar IA). Botón al chat más urgente y botón «Pregúntale a Redzy» que abre el asistente ya existente.
2. **Por responder:** primero quien está por perder las 24 h, luego quien más espera. Ventana cerrada aparte: «solo plantilla».
3. **Quieren comprar:** «Quiere comprar» o «Pide precio». Sin datos, no se muestra.
4. **Cuatro cifras** (abre en 7 días): personas que escribieron, esperando ahora, tiempo típico en contestar (mediana) y contactos nuevos.
5. **¿A qué hora te escriben?** Nuevo. Día × franja, con una frase de conclusión.
6. **Tu equipo ahora:** cuántos chats tiene esperando cada persona, incluido el dueño. El detalle queda en Informes.
7. **Redzy y la IA:** una línea (chats que atendió sola) y, si hay, preguntas sin responder con botón a la pantalla existente. El detalle queda en Informes.
8. **Última difusión:** reutiliza los números que ya se cuentan.
9. **Avisos**, solo si hay problema: WhatsApp desconectado o plantilla rechazada, con enlace a Configuración.

Se quitan del Resumen: la frase de la fuente, los cuadros en cero, «Resueltas sin humano» como cifra principal y la gráfica de volumen diario (ya está en Informes). El asesor ve 1 a 4 solo con lo suyo.

## Hallazgos en lo de hoy

- «Responder» aparece en un chat vencido hace 18 días, con la ventana de 24 h cerrada.
- `team()` solo cuenta asesor y encargado: el dueño y el administrador no aparecen, tampoco en Informes.
- «Conversaciones nuevas» cuenta chats creados: quien vuelve a escribir no suma.
- «1 pendientes · 1 conversaciones» está mal escrito.

## Criterios de aceptación

- A 375 px no hay desplazamiento lateral; saludo y primer pendiente caben en la primera vista.
- Cada bloque sin datos dice qué hacer o no se muestra.
- Nada de lo oculto en el Básico aparece.
- Cada cifra sale solo de la cuenta activa; el asesor solo ve lo suyo, filtrado en el servidor.
- Una misma cifra da igual en Resumen e Informes.
- Los planes superiores no pierden lo que ya tienen.

## Tareas

- **A1** Diseño (este documento).
- **A2** Poses nuevas de Redzy, aprobadas por la persona (solo imágenes).
- **A3** Parte de arriba: bloques 1 a 4.
- **A4** Parte de abajo: bloques 5 a 9 y repaso final.
