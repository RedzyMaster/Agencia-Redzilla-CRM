#!/usr/bin/env bash
# Prueba de punta a punta de las copias (S7). Crea todo desechable (base, archivos y un almacenamiento S3 que
# hace de Cloudflare R2), no usa cuentas reales ni toca la base de nadie, y lo borra al terminar.
# Uso: bash deploy/copias/probar.sh   (necesita Docker)
set -uo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash en Windows no debe reescribir las rutas de los contenedores

AQUI="$(cd "$(dirname "$0")" && pwd)"
TRABAJO="$(mktemp -d)"
P="s7prueba$$"
RCLONE_IMAGE="${RCLONE_IMAGE:-rclone/rclone:latest}"
FALLOS=0
TOTAL=0

limpiar() {
  docker rm -fv "$P-db" "$P-s3" >/dev/null 2>&1
  docker volume rm "${P}_media" "${P}_media_prueba" "${P}_s3" "${P}_vacio" "${P}_otro" "${P}_destino" >/dev/null 2>&1
  docker network rm "$P" >/dev/null 2>&1
  rm -rf "$TRABAJO"
}
trap limpiar EXIT

comprobar() { # comprobar "qué" comando...
  local que="$1"
  shift
  TOTAL=$((TOTAL + 1))
  if "$@" >"$TRABAJO/ultimo.log" 2>&1; then
    echo "  bien  $que"
  else
    echo "  MAL   $que"
    sed 's/^/        /' "$TRABAJO/ultimo.log" | tail -8
    FALLOS=$((FALLOS + 1))
  fi
}
no() { ! "$@"; }
igual() { [ "$1" = "$2" ] || { echo "esperaba «$2» y salió «$1»"; return 1; }; }
contiene() { grep -qF -- "$2" <<<"$1" || { echo "no aparece «$2» en:"; echo "$1"; return 1; }; }

sql() { docker exec -i "$P-db" psql -U redzy -d "$1" -v ON_ERROR_STOP=1 -tAc "$2"; }
en_volumen() { docker run --rm -v "$1:/datos" --entrypoint sh "$RCLONE_IMAGE" -c "$2"; }
huella() { en_volumen "$1" 'cd /datos && find . -type f -exec md5sum {} + | sort -k2'; }
crudo() { docker run --rm -v "${P}_s3:/s" --entrypoint sh "$RCLONE_IMAGE" -c "$1"; }
cifrado() { # rclone contra el destino cifrado, para sembrar y revisar
  docker run --rm -i --network "$P" \
    -e RCLONE_CONFIG_R2_TYPE=s3 -e RCLONE_CONFIG_R2_PROVIDER=Rclone -e RCLONE_CONFIG_R2_ENDPOINT="http://$P-s3:8080" \
    -e RCLONE_CONFIG_R2_ACCESS_KEY_ID="$LLAVE" -e RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$SECRETO" \
    -e RCLONE_CONFIG=/dev/null -e RCLONE_CONFIG_C_TYPE=crypt -e RCLONE_CONFIG_C_REMOTE=r2:copias -e RCLONE_CONFIG_C_PASSWORD="$OFUSCADA" \
    "$RCLONE_IMAGE" "$@"
}
existe() { [ -n "$(cifrado lsf "c:$1" 2>/dev/null)" ]; }
sembrar() { echo dato | cifrado rcat "c:$1"; }

copia() { COPIAS_CONFIG="$TRABAJO/copias.env" bash "$AQUI/copia.sh" "$@"; }
restaurar() { COPIAS_CONFIG="$TRABAJO/copias.env" bash "$AQUI/restaurar.sh" "$@"; }
avisos() { cat "$TRABAJO/avisos.log" 2>/dev/null; }
borrar_avisos() { : >"$TRABAJO/avisos.log"; }
dia() { TZ='<-05>5' date -d "$1" +%F; }

echo "Preparando base, archivos y almacenamiento desechables…"
LLAVE="prueba$RANDOM$RANDOM"
SECRETO="s$RANDOM$RANDOM$RANDOM$RANDOM"
CLAVE="clave de prueba $RANDOM$RANDOM"
OFUSCADA="$(printf '%s' "$CLAVE" | docker run --rm -i "$RCLONE_IMAGE" obscure -)"

docker network create "$P" >/dev/null
docker volume create "${P}_s3" >/dev/null
crudo 'mkdir -p /s/copias'
docker run -d --name "$P-s3" --network "$P" -v "${P}_s3:/s" "$RCLONE_IMAGE" \
  serve s3 --auth-key "$LLAVE,$SECRETO" --addr :8080 /s >/dev/null
docker run -d --name "$P-db" --network "$P" -e POSTGRES_USER=redzy -e POSTGRES_PASSWORD="p$RANDOM$RANDOM" \
  -e POSTGRES_DB=redzy --label com.docker.compose.service=redzilla-db --label "com.docker.compose.project=$P" \
  postgres:16-alpine >/dev/null
for _ in $(seq 60); do docker exec "$P-db" pg_isready -h 127.0.0.1 -U redzy -d redzy >/dev/null 2>&1 && break; sleep 1; done
sql redzy 'CREATE TABLE "Account"(id text primary key, name text);
  CREATE TABLE "MessageAttachment"(id serial primary key, "accountId" text, "storageRef" text);
  INSERT INTO "Account" VALUES ('"'"'c1'"'"', '"'"'Ferretería Ñandú'"'"'), ('"'"'c2'"'"', '"'"'Dos'"'"');
  INSERT INTO "MessageAttachment"("accountId","storageRef") VALUES ('"'"'c1'"'"','"'"'c1/foto'"'"'), ('"'"'c2'"'"','"'"'c2/video'"'"');' >/dev/null

docker volume create --label "com.docker.compose.project=$P" --label com.docker.compose.volume=mediadata "${P}_media" >/dev/null
docker volume create "${P}_vacio" >/dev/null
en_volumen "${P}_media" 'mkdir -p /datos/c1 /datos/c2 && echo FOTO-SECRETA >/datos/c1/foto && head -c 3000000 /dev/urandom >/datos/c2/video && echo sobra >/datos/c1/viejo && chown -R 1000:1000 /datos'

mkdir -p "$TRABAJO/bin"
cat >"$TRABAJO/bin/curl" <<EOF
#!/usr/bin/env bash
for a in "\$@"; do case "\$a" in https://*) echo "\$a" >>"$TRABAJO/avisos-en-argumentos.log" ;; esac; done
[[ " \$* " != *" -K - "* ]] || sed -n 's/^url = "\\(.*\\)"\$/\\1/p' >>"$TRABAJO/avisos.log"
EOF
chmod +x "$TRABAJO/bin/curl"
export PATH="$TRABAJO/bin:$PATH"

# docker que falla a propósito en un punto concreto (FALLO=...), para probar fallos a mitad de la copia.
export DOCKER_REAL="$(command -v docker)"
mkdir -p "$TRABAJO/falsos"
cat >"$TRABAJO/falsos/docker" <<'FIN'
#!/usr/bin/env bash
case "${FALLO:-}:$*" in
  volcado:exec*pg_dump*) exit 1 ;;
  lectura:exec*"pg_restore --list"*) exit 1 ;;
  cortar:exec*" cat /tmp/redzy-"*) "$DOCKER_REAL" "$@" | head -c 100; exit 0 ;;
  listar-mensual:run*" lsf copias:base/mensual/"*) exit 1 ;;
esac
exec "$DOCKER_REAL" "$@"
FIN
chmod +x "$TRABAJO/falsos/docker"
con_fallo() { FALLO="$1" PATH="$TRABAJO/falsos:$PATH" COPIAS_CONFIG="$TRABAJO/copias.env" bash "$AQUI/copia.sh" "$2"; }

cat >"$TRABAJO/copias.env" <<EOF
COPIAS_R2_ENDPOINT='http://$P-s3:8080'
COPIAS_R2_ACCESS_KEY_ID='$LLAVE'
COPIAS_R2_SECRET_ACCESS_KEY='$SECRETO'
COPIAS_R2_BUCKET='copias'
COPIAS_CLAVE='$CLAVE'
COPIAS_AVISO_BASE_URL='https://aviso.invalid/base'
COPIAS_AVISO_ARCHIVOS_URL='https://aviso.invalid/archivos'
COPIAS_DB_CONTAINER='$P-db'
COPIAS_MEDIA_VOLUME='${P}_media'
COPIAS_S3_PROVIDER='Rclone'
COPIAS_DOCKER_RED='$P'
RCLONE_IMAGE='$RCLONE_IMAGE'
EOF

echo "1. Copia completa"
borrar_avisos
comprobar "copia base y archivos sin errores" copia todo
comprobar "queda una copia frecuente, una diaria y una mensual" igual \
  "$(for c in frecuente diaria mensual; do cifrado lsf "c:base/$c" | grep -c '\.dump$'; done | tr '\n' ' ')" "1 1 1 "
comprobar "avisa que la base salió bien" grep -qx https://aviso.invalid/base "$TRABAJO/avisos.log"
comprobar "avisa que los archivos salieron bien" grep -qx https://aviso.invalid/archivos "$TRABAJO/avisos.log"
comprobar "las direcciones de aviso no van en la línea de comandos" no test -s "$TRABAJO/avisos-en-argumentos.log"
comprobar "no manda ningún aviso de fallo" no grep -q '/fail' "$TRABAJO/avisos.log"
comprobar "en el destino no se leen los nombres" no crudo 'find /s | grep -E "redzy-|foto|video|\.dump"'
comprobar "en el destino no se lee el contenido" no crudo 'grep -rqE "FOTO-SECRETA|Account" /s'

echo "2. Restaurar la base en una base de pruebas"
sembrar "base/frecuente/redzy-2000-01-01_000000.dump" # una antigua: «ultima» no debe elegirla
comprobar "restaura la última copia" restaurar base ultima redzy_prueba
comprobar "vuelven los datos, con tildes" igual "$(sql redzy_prueba 'SELECT name FROM "Account" WHERE id='"'"'c1'"'"'')" "Ferretería Ñandú"
comprobar "la base real no cambió" igual "$(sql redzy 'SELECT count(*) FROM "Account"')" "2"
comprobar "listar muestra las copias" contiene "$(restaurar listar 2>&1)" "frecuente/redzy-"

echo "3. Restaurar los archivos en un volumen de pruebas"
comprobar "restaura los archivos" restaurar archivos "${P}_media_prueba"
comprobar "los archivos son idénticos" igual "$(huella "${P}_media_prueba")" "$(huella "${P}_media")"
comprobar "quedan del usuario de la aplicación" igual "$(en_volumen "${P}_media_prueba" 'stat -c %u /datos/c1/foto')" "1000"
comprobar "cada archivo que nombra la base está" restaurar revisar redzy_prueba "${P}_media_prueba"
en_volumen "${P}_media_prueba" 'rm /datos/c1/foto'
comprobar "y avisa si falta uno" no restaurar revisar redzy_prueba "${P}_media_prueba"

echo "4. Lo peligroso se rechaza"
comprobar "no restaura sobre la base redzy" no restaurar base ultima redzy
comprobar "no acepta un nombre sin _prueba" no restaurar base ultima otra
comprobar "no pisa una base que ya existe" no restaurar base ultima redzy_prueba
comprobar "no escribe en el volumen real" no restaurar archivos "${P}_media"
comprobar "no pisa un volumen que ya existe" no restaurar archivos "${P}_media_prueba"
comprobar "rechaza un volumen sin _prueba" no restaurar archivos "${P}_otro"
comprobar "y no lo crea" no docker volume inspect "${P}_otro"
sembrar "base/frecuente/redzy-2000-01-01_000001.dump"
comprobar "una copia dañada no se da por restaurada" no restaurar base frecuente/redzy-2000-01-01_000001.dump rota_prueba
comprobar "y no deja la base a medias" igual "$(sql redzy "SELECT count(*) FROM pg_database WHERE datname='rota_prueba'")" "0"
comprobar "la base real sigue igual" igual "$(sql redzy 'SELECT count(*) FROM "Account"')" "2"

echo "5. Un archivo borrado se conserva aparte"
en_volumen "${P}_media" 'rm /datos/c1/viejo'
comprobar "la copia de archivos sigue saliendo bien" copia archivos
comprobar "ya no está entre los actuales" no existe "archivos/actual/c1/viejo"
comprobar "quedó guardado entre los borrados de hoy" existe "archivos/borrados/$(dia now)/c1/viejo"
docker volume rm "${P}_media_prueba" >/dev/null
comprobar "se puede recuperar al restaurar con borrados" restaurar archivos "${P}_media_prueba" --con-borrados
comprobar "y vuelve a estar" en_volumen "${P}_media_prueba" 'test -f /datos/c1/viejo'

echo "6. Retención (7 días, 30 días, 6 meses)"
en_limite="$(TZ='<-05>5' date -d "$(dia now | cut -c1-7)-01 -6 months" +%Y-%m)"
fuera="$(TZ='<-05>5' date -d "$(dia now | cut -c1-7)-01 -7 months" +%Y-%m)"
sembrar "base/frecuente/redzy-$(dia '-7 days')_0000.dump"
sembrar "base/diaria/redzy-$(dia '-30 days').dump"
sembrar "base/mensual/redzy-$en_limite.dump"
sembrar "base/mensual/redzy-$fuera.dump"
sembrar "archivos/borrados/$(dia '-30 days')/c1/limite"
sembrar "base/frecuente/redzy-$(dia '-8 days')_0000.dump"
sembrar "base/frecuente/redzy-$(dia '-6 days')_0000.dump"
sembrar "base/diaria/redzy-$(dia '-31 days').dump"
sembrar "base/diaria/redzy-$(dia '-29 days').dump"
sembrar "base/mensual/redzy-$(dia '-8 months' | cut -c1-7).dump"
sembrar "base/mensual/redzy-$(dia '-5 months' | cut -c1-7).dump"
sembrar "archivos/borrados/$(dia '-31 days')/c1/antiguo"
sembrar "archivos/borrados/$(dia '-29 days')/c1/reciente"
comprobar "copia con retención" copia todo
comprobar "borra la frecuente de 8 días" no existe "base/frecuente/redzy-$(dia '-8 days')_0000.dump"
comprobar "conserva la de 6 días" existe "base/frecuente/redzy-$(dia '-6 days')_0000.dump"
comprobar "borra la diaria de 31 días" no existe "base/diaria/redzy-$(dia '-31 days').dump"
comprobar "conserva la de 29 días" existe "base/diaria/redzy-$(dia '-29 days').dump"
comprobar "borra la mensual de 8 meses" no existe "base/mensual/redzy-$(dia '-8 months' | cut -c1-7).dump"
comprobar "conserva la de 5 meses" existe "base/mensual/redzy-$(dia '-5 months' | cut -c1-7).dump"
comprobar "borra lo eliminado hace 31 días" no existe "archivos/borrados/$(dia '-31 days')/c1/antiguo"
comprobar "conserva lo eliminado hace 29" existe "archivos/borrados/$(dia '-29 days')/c1/reciente"

comprobar "conserva la frecuente de 7 días justos" existe "base/frecuente/redzy-$(dia '-7 days')_0000.dump"
comprobar "conserva la diaria de 30 días justos" existe "base/diaria/redzy-$(dia '-30 days').dump"
comprobar "conserva la mensual de hace 6 meses" existe "base/mensual/redzy-$en_limite.dump"
comprobar "borra la mensual de hace 7 meses" no existe "base/mensual/redzy-$fuera.dump"
comprobar "conserva lo eliminado hace 30 días justos" existe "archivos/borrados/$(dia '-30 days')/c1/limite"

echo "7. Los fallos avisan y no dañan lo guardado"
sembrar "base/frecuente/redzy-$(dia '-8 days')_0000.dump"
frecuentes="$(cifrado lsf c:base/frecuente | sort)"
borrar_avisos
comprobar "falla si no se puede volcar la base" no con_fallo volcado base
comprobar "y avisa" grep -qx https://aviso.invalid/base/fail "$TRABAJO/avisos.log"
comprobar "sin borrar antes las copias antiguas" igual "$(cifrado lsf c:base/frecuente | sort)" "$frecuentes"
comprobar "falla si el volcado no se puede leer" no con_fallo lectura base
comprobar "y esa copia no queda como disponible" igual "$(cifrado lsf c:base/frecuente | sort)" "$frecuentes"
sembrar "base/subiendo/redzy-2000-01-01_000000.dump"
comprobar "falla si lo subido queda cortado" no con_fallo cortar base
comprobar "y la copia cortada no queda como disponible" igual "$(cifrado lsf c:base/frecuente | sort)" "$frecuentes"
comprobar "ni quedan restos de subidas anteriores" igual "$(cifrado lsf -R --files-only c:base/subiendo 2>/dev/null)" ""
mes_actual="base/mensual/redzy-$(dia now | cut -c1-7).dump"
cifrado deletefile "c:$mes_actual"
echo ORIGINAL | cifrado rcat "c:$mes_actual"
comprobar "falla si no puede consultar la copia mensual" no con_fallo listar-mensual base
comprobar "y no la sobrescribe" igual "$(cifrado cat "c:$mes_actual")" "ORIGINAL"
borrar_avisos
antes="$(cifrado lsf -R c:base | sort)"
sed "s/^COPIAS_DB_CONTAINER=.*/COPIAS_DB_CONTAINER='no-existe'/" "$TRABAJO/copias.env" >"$TRABAJO/roto.env"
borrar_avisos
comprobar "falla si el contenedor de la base no está" no env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/copia.sh" base
comprobar "lo escrito delante de la orden manda sobre el archivo" no env COPIAS_DB_CONTAINER=tampoco COPIAS_CONFIG="$TRABAJO/copias.env" bash "$AQUI/copia.sh" base
borrar_avisos
env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/copia.sh" base >/dev/null 2>&1
comprobar "y avisa del fallo" contiene "$(avisos)" "https://aviso.invalid/base/fail"
comprobar "sin tocar las copias que había" igual "$(cifrado lsf -R c:base | sort)" "$antes"

sed "s/^COPIAS_R2_SECRET_ACCESS_KEY=.*/COPIAS_R2_SECRET_ACCESS_KEY='mala'/" "$TRABAJO/copias.env" >"$TRABAJO/roto.env"
borrar_avisos
comprobar "falla si el almacenamiento rechaza la llave" no env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/copia.sh" todo
comprobar "y avisa del fallo de las dos" igual "$(grep -c '/fail' "$TRABAJO/avisos.log")" "2"

sed "s/^COPIAS_MEDIA_VOLUME=.*/COPIAS_MEDIA_VOLUME='${P}_vacio'/" "$TRABAJO/copias.env" >"$TRABAJO/roto.env"
borrar_avisos
comprobar "falla si la carpeta de archivos aparece vacía" no env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/copia.sh" archivos
comprobar "y avisa" contiene "$(avisos)" "https://aviso.invalid/archivos/fail"
comprobar "sin mover los archivos guardados" existe "archivos/actual/c1/foto"

en_volumen "${P}_media" 'rm /datos/c1/foto'
{ cat "$TRABAJO/copias.env"; echo "COPIAS_MAX_BORRADOS=0"; } >"$TRABAJO/roto.env"
comprobar "se detiene si hay más borrados que el tope" no env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/copia.sh" archivos
comprobar "y lo guardado sigue ahí" existe "archivos/actual/c1/foto"
en_volumen "${P}_media" 'echo FOTO-SECRETA >/datos/c1/foto && chown 1000:1000 /datos/c1/foto'

sed "s/^COPIAS_MEDIA_VOLUME=.*/COPIAS_MEDIA_VOLUME='${P}_no_existe'/" "$TRABAJO/copias.env" >"$TRABAJO/roto.env"
comprobar "falla si el volumen no existe" no env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/copia.sh" archivos
comprobar "y no lo crea por accidente" no docker volume inspect "${P}_no_existe"

sed "/^COPIAS_AVISO_BASE_URL=/d" "$TRABAJO/copias.env" >"$TRABAJO/roto.env"
comprobar "no copia si falta configurar el aviso" no env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/copia.sh" base

sed "s/^COPIAS_CLAVE=.*/COPIAS_CLAVE='otra clave'/" "$TRABAJO/copias.env" >"$TRABAJO/roto.env"
comprobar "con otra clave de cifrado no se restaura" no env COPIAS_CONFIG="$TRABAJO/roto.env" bash "$AQUI/restaurar.sh" base ultima clave_prueba
comprobar "y no deja una base a medias" igual "$(sql redzy "SELECT count(*) FROM pg_database WHERE datname='clave_prueba'")" "0"

echo "8. En el servidor encuentra solo la base y los archivos"
sed "/^COPIAS_DB_CONTAINER=/d; /^COPIAS_MEDIA_VOLUME=/d" "$TRABAJO/copias.env" >"$TRABAJO/solo.env"
comprobar "copia sin decirle cuáles son" env COPIAS_CONFIG="$TRABAJO/solo.env" bash "$AQUI/copia.sh" todo
salida="$(cat "$TRABAJO/ultimo.log")"
comprobar "usó el contenedor de Redzilla" contiene "$salida" "desde $P-db"
comprobar "y su volumen de archivos" contiene "$salida" "del volumen ${P}_media"

echo "9. Los pasos de la guía funcionan tal como están escritos"
docker volume create "${P}_destino" >/dev/null
en_volumen "${P}_destino" 'mkdir -p /datos/c1 && echo DE-HOY >/datos/c1/foto'
docker volume rm "${P}_media_prueba" >/dev/null
comprobar "restaura archivos para recuperar" restaurar archivos "${P}_media_prueba"
pasos="$(grep -E '^ +docker run .*:/destino' "$AQUI/../README.md" |
  sed "s/redzy_media_prueba/${P}_media_prueba/g; s/<volumen-mediadata>/${P}_destino/g; s|rclone/rclone:[^ ]*|$RCLONE_IMAGE|g")"
comprobar "la guía trae los dos comandos" igual "$(grep -c . <<<"$pasos")" "2"
comprobar "se ejecutan sin error" bash -ec "$pasos"
comprobar "devuelven los archivos que faltaban" en_volumen "${P}_destino" 'test -s /datos/c2/video'
comprobar "sin reemplazar los que ya estaban" en_volumen "${P}_destino" 'grep -qx DE-HOY /datos/c1/foto'
comprobar "y quedan del usuario de la aplicación" igual "$(en_volumen "${P}_destino" 'stat -c %u /datos/c2 /datos/c2/video' | tr '\n' ' ')" "1000 1000 "
comprobar "el cron copia la base cada 6 horas" grep -qE '^0 \*/6 \* \* \* root .*copia.sh base' "$AQUI/redzy-copias.cron"
comprobar "y los archivos cada día a las 3:00 de Colombia" grep -qE '^0 8 \* \* \* root .*copia.sh archivos' "$AQUI/redzy-copias.cron"

echo
echo "$((TOTAL - FALLOS)) de $TOTAL comprobaciones bien."
[ "$FALLOS" -eq 0 ]
