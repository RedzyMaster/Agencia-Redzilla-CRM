# Unirse al equipo con Google o Facebook (2027-01-01)

Desde la invitación salen «Continuar con Google» y «Continuar con Facebook».

Decisión: el enlace solo no basta, porque quien invita también lo conoce. Google entra sin código si su correo verificado es el invitado. Facebook, la primera vez, pide además el código (no dice si el correo está verificado).

No comprobado: Google y Facebook reales, celular real, producción. Sin migraciones ni variables nuevas; para volver atrás, revertir el merge.

Tropiezos: el nombre de la carpeta de trabajo coincidía con el filtro de Playwright y corrió toda la batería (filtrar con `e2e.<archivo>\.spec`). Un `deleteMany` de prueba con un id `undefined` vació las cuentas de mi base de pruebas; la limpieza ya lo impide.

## Revisión (tres revisores, aprobada sobre 7b5a73f2)
Halló que la llave de Facebook del `#` y los términos de la dirección se podían plantar en el navegador de otra persona; ahora salen de cookies puestas en el propio navegador. Quedan dos textos menores (mensaje de «otra cuenta» y «pide el código» sin correo en el servidor) y, aparte y anterior a esto, revisar `/registro/facebook#…`.
Verificado: 5960 unitarias y 133 de integración; pantalla en los seis anchos (una prueba de teclado en `ingreso-basico` falló una vez y pasó 3 de 3 al repetirla).
