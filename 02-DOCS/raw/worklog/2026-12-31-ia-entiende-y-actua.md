# 2026-12-31 — La IA entiende y actúa, parte 3: acciones

- Pedido: que el agente pueda mover en el embudo, crear un recordatorio y anotar datos del cliente.
- Por qué: la IA solo conversaba; lo que entendía no quedaba en el CRM.
- Hecho: cada acción se enciende por agente (apagadas al crear); en Activo lo hace y deja nota con «Deshacer»; en Con revisión va en la propuesta; el chat de prueba dice qué haría. Parte 1 (video, Word, Excel) y parte 2 (sitio web) ya estaban unidas.
- Archivos: `backend/src/modules/ai/agent-actions.ts`, `ai-actions.service.ts`, migración `20270113140000_ia_acciones`.
- Revisión: corregido que un correo escrito por un cliente podía mezclar dos contactos, que las notas ocultaban mensajes sin contestar, que «Deshacer» descartaba un recordatorio ya cambiado y que un `actions` mal formado tumbaba la respuesta.
- Sigue: probar en la página real y Gemini de pago (el responsable lo dejó para el final).
