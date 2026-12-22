#!/usr/bin/env bash
# Lo que comparten copia.sh y restaurar.sh (S7). No se ejecuta solo.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # solo para probar en Windows; en Linux no hace nada
umask 077
export RCLONE_CONFIG=/dev/null # rclone se configura solo por variables

CONFIG="${COPIAS_CONFIG:-/etc/redzy-copias.env}"

decir() { echo "$(TZ='<-05>5' date '+%F %T') $*"; }
fallar() {
  decir "ERROR: $*" >&2
  exit 1
}

exigir() {
  local v
  for v in "$@"; do
    [ -n "${!v:-}" ] || fallar "falta la variable $v en $CONFIG"
  done
}

# Fecha de Colombia (UTC-5, sin horario de verano): fecha '-7 days' '+%F'
fecha() { TZ='<-05>5' date -d "$1" "${2:-+%F}"; }

cargar_configuracion() {
  [ -r "$CONFIG" ] || fallar "no se puede leer $CONFIG (copia copias.env.example y complétalo)"
  # Lo que se escriba delante de la orden manda sobre el archivo (pruebas y casos puntuales).
  local v antes=()
  for v in COPIAS_DB_CONTAINER COPIAS_MEDIA_VOLUME COPIAS_MAX_BORRADOS; do
    [ -z "${!v:-}" ] || antes+=("$v=${!v}")
  done
  set -a
  # shellcheck disable=SC1090
  . "$CONFIG"
  set +a
  for v in ${antes[@]+"${antes[@]}"}; do export "$v"; done
  # Fijada por su huella: esta imagen recibe las llaves y los datos.
  RCLONE_IMAGE="${RCLONE_IMAGE:-rclone/rclone:1.76.1@sha256:62dae32d3bf7a5d665b6bdb184ae8a154f94a4ef3481de0172d9f25768166134}"
}

# Deja listos los dos destinos de rclone (R2 y, encima, el cifrado) solo en variables de entorno:
# ninguna llave va en la línea de comandos ni queda escrita en otro archivo.
preparar_destino() {
  exigir COPIAS_R2_ENDPOINT COPIAS_R2_ACCESS_KEY_ID COPIAS_R2_SECRET_ACCESS_KEY COPIAS_R2_BUCKET COPIAS_CLAVE
  export RCLONE_CONFIG_R2_TYPE=s3
  export RCLONE_CONFIG_R2_PROVIDER="${COPIAS_S3_PROVIDER:-Cloudflare}"
  export RCLONE_CONFIG_R2_ENDPOINT="$COPIAS_R2_ENDPOINT"
  export RCLONE_CONFIG_R2_ACCESS_KEY_ID="$COPIAS_R2_ACCESS_KEY_ID"
  export RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$COPIAS_R2_SECRET_ACCESS_KEY"
  export RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
  export RCLONE_CONFIG_COPIAS_TYPE=crypt
  export RCLONE_CONFIG_COPIAS_REMOTE="r2:$COPIAS_R2_BUCKET"
  RCLONE_CONFIG_COPIAS_PASSWORD="$(printf '%s' "$COPIAS_CLAVE" | docker run --rm -i --log-driver none "$RCLONE_IMAGE" obscure -)"
  export RCLONE_CONFIG_COPIAS_PASSWORD
}

# rclone corre en un contenedor desechable: el servidor solo necesita Docker.
# VOLUMEN="nombre:/datos[:ro]" monta un volumen para esa llamada.
rc() {
  # Sin registro de Docker: por la salida pasa la base sin cifrar al restaurar.
  local args=(run --rm --log-driver none) v
  # La entrada solo se conecta para subir; si no, se tragaría las órdenes que vengan detrás.
  [ "$1" != rcat ] || args+=(-i)
  [ -z "${COPIAS_DOCKER_RED:-}" ] || args+=(--network "$COPIAS_DOCKER_RED")
  [ -z "${VOLUMEN:-}" ] || args+=(-v "$VOLUMEN")
  for v in $(compgen -v RCLONE_CONFIG); do args+=(-e "$v"); done
  docker "${args[@]}" "$RCLONE_IMAGE" --retries 3 --low-level-retries 5 "$@"
}

# Lista nombres de una carpeta del destino. Una carpeta que no existe es una lista vacía;
# cualquier otro fallo (llave, red) se propaga.
listar() {
  local ruta="$1" salida codigo=0
  shift
  salida="$(rc lsf "$ruta" "$@")" || codigo=$?
  [ "$codigo" -eq 0 ] || [ "$codigo" -eq 3 ] || return "$codigo"
  printf '%s' "$salida"
}

contenedor_base() {
  local c="${COPIAS_DB_CONTAINER:-}"
  if [ -z "$c" ]; then
    c="$(docker ps --filter label=com.docker.compose.service=redzilla-db --format '{{.Names}}')"
    [ -n "$c" ] || fallar "no encuentro el contenedor de la base; define COPIAS_DB_CONTAINER"
    [ "$(wc -l <<<"$c")" -eq 1 ] || fallar "hay varios contenedores redzilla-db; define COPIAS_DB_CONTAINER"
  fi
  [ "$(docker inspect -f '{{.State.Running}}' "$c" 2>/dev/null)" = true ] || fallar "el contenedor de la base «$c» no está encendido"
  echo "$c"
}

volumen_archivos() {
  local v="${COPIAS_MEDIA_VOLUME:-}" proyecto
  if [ -z "$v" ]; then
    proyecto="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$(contenedor_base)")"
    v="$(docker volume ls -q --filter label=com.docker.compose.project="$proyecto" --filter label=com.docker.compose.volume=mediadata)"
    [ -n "$v" ] && [ "$(wc -l <<<"$v")" -eq 1 ] || fallar "no encuentro el volumen de archivos; define COPIAS_MEDIA_VOLUME"
  fi
  # Sin esta comprobación Docker crearía un volumen vacío con ese nombre.
  docker volume inspect "$v" >/dev/null 2>&1 || fallar "el volumen de archivos «$v» no existe"
  echo "$v"
}
