# El registro con Google solo en el mismo navegador (2027-01-02)

El enlace `/registro/google#<llave>` se podía mandar a otra persona y, si completaba negocio y términos, quedaba usando una cuenta unida al Google del que lo mandó. Reproducido con una prueba; arreglado igual que Facebook (PR 434), con una cookie puesta en la vuelta de Google.

Sin migraciones ni variables nuevas. Para volver atrás, revertir el merge. Un registro a medias al desplegar pide entrar con Google otra vez.

Verificado: 5960 unitarias; 128 de integración (Google, Facebook, invitación, registro); compilación y lint del servidor y la web; 32 de pantalla (Google y términos, computador y celular). No se corrió toda la batería de pantallas. No comprobado: Google real, celular real, producción.
