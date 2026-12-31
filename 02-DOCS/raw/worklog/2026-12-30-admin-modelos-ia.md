# 2026-12-30 · Elegir el modelo de la IA de arranque en el administrador

- Rama `feat/admin-modelos-ia` (base `desarrollo`). Commits `066932e5` y `e1d78a19`.
- Qué cambia: en «IA de la plataforma», Groq, Gemini y OpenRouter permiten elegir el modelo de una lista. Con llave puesta se prueba antes de guardar. Queda en la auditoría. Los clientes no reciben ningún control nuevo.
- Trae migración (tabla `PlatformAiModel`, solo añade).
- Pruebas: unitarias 375 archivos / 5694 pasan; e2e del servidor 1022 pasan, 8 omitidas (antes de `e1d78a19`, que solo añade pruebas); e2e de llaves 11 pasan; navegador 66 pasan, 9 omitidas, 1 de auditoría falló una vez y pasó al repetirla dos veces.
- Revisión (nivel 2, tres revisores): seguridad sin hallazgos; funcionamiento solo detalles menores; pruebas, cuatro huecos cerrados en `e1d78a19` y comprobados metiendo los cuatro fallos a propósito.
- Menores sin cambiar: se prueba solo con la primera llave del panel; un modelo guardado que se retire del código seguiría usándose; la comprobación es solo de texto, así que tras cambiar Gemini hay que probar un audio o PDF real.
