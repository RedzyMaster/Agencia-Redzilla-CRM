# El registro con Facebook solo en el mismo navegador (2027-01-02)

El enlace `/registro/facebook#<llave>` se podía mandar a otra persona y, si completaba correo y código, el Facebook del que lo mandó quedaba unido a su cuenta. Reproducido con una prueba; arreglado atando la llave a una cookie puesta en la vuelta de Facebook.

Sin migraciones ni variables nuevas. Para volver atrás, revertir el merge. Los enlaces a medias en el momento del despliegue piden entrar con Facebook otra vez.

No comprobado: Facebook real, celular real, producción.

Verificado: 5960 unitarias; integración 136 (5 de `ajustes-equipo` se pasaron de tiempo con la máquina recién encendida y pasaron 11 de 11 al repetirlas solas); compilación del servidor. La web no cambia.

Tropiezos: en esta máquina no hay Python (editar con `node`); tras reiniciar, Docker queda apagado.

## Tras la revisión
El mensaje nuevo rompía una prueba de pantalla que no se había corrido y a los 15 minutos culpaba al navegador: ahora dice «El enlace no es válido en este navegador o ya venció». Pruebas nuevas para la anotación de la invitación y los 15 minutos. Verificado: 62 de integración (Facebook e invitación), 20 de pantalla de Facebook (computador y celular), compilación del servidor y de la web.
