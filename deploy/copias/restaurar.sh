#!/usr/bin/env bash
# Restaura una copia en una base y un volumen DE PRUEBAS (S7). Nunca escribe sobre la base ni los archivos reales:
# pasar la copia a producción es un paso manual aparte, descrito en deploy/README.md.
#   restaurar.sh listar
#   restaurar.sh base <ultima | carpeta/archivo.dump> <base_prueba>
#   restaurar.sh archivos <volumen_prueba> [--con-borrados]
#   restaurar.sh revisar <base_prueba> <volumen_prueba>
. "$(dirname "$0")/comun.sh"

USO="uso: restaurar.sh listar | base <ultima|carpeta/archivo.dump> <base_prueba> | archivos <volumen_prueba> [--con-borrados] | revisar <base_prueba> <volumen_prueba>"

exigir_base_de_pruebas() {
  [[ "${1:-}" =~ ^[a-z][a-z0-9_]*_prueba$ ]] || fallar "el nombre de la base debe terminar en _prueba (ej. redzy_prueba)"
}
exigir_volumen_de_pruebas() {
  [[ "${1:-}" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]*_prueba$ ]] || fallar "el nombre del volumen debe terminar en _prueba (ej. redzy_media_prueba)"
}
sql() { docker exec -i "$db" psql -U redzy -d "$1" -v ON_ERROR_STOP=1 -tAc "$2"; }

listar_copias() {
  local carpeta
  for carpeta in frecuente diaria mensual; do
    listar "copias:base/$carpeta" | sort | sed "s|^|$carpeta/|"
    echo
  done
  echo "Fechas con archivos borrados guardados:"
  listar copias:archivos/borrados --dirs-only | sort
  echo
}

restaurar_base() {
  local copia="${1:-}" destino="${2:-}" ultima
  exigir_base_de_pruebas "$destino"
  db="$(contenedor_base)"
  [ -z "$(sql postgres "SELECT 1 FROM pg_database WHERE datname='$destino'")" ] ||
    fallar "la base «$destino» ya existe; usa otro nombre o bórrala tú (dropdb) si es de una prueba anterior"

  if [ "$copia" = ultima ]; then
    ultima="$(listar copias:base/frecuente | sort | tail -n 1)"
    [ -n "$ultima" ] || fallar "no hay copias de la base (o la clave de cifrado no es la de las copias)"
    copia="frecuente/$ultima"
  fi
  [ -n "$(listar "copias:base/$copia")" ] || fallar "no existe la copia «$copia» (mira: restaurar.sh listar)"

  docker exec "$db" createdb -U redzy "$destino"
  decir "restaurando $copia en la base «$destino»"
  if ! rc cat "copias:base/$copia" | docker exec -i "$db" pg_restore -U redzy -d "$destino" --no-owner --exit-on-error; then
    docker exec "$db" dropdb -U redzy "$destino"
    fallar "la restauración falló; la base de pruebas a medias se borró"
  fi
  decir "lista. Cuentas en la copia: $(sql "$destino" 'SELECT count(*) FROM "Account"')"
}

restaurar_archivos() {
  local destino="${1:-}" borrados="${2:-}" d lista
  exigir_volumen_de_pruebas "$destino"
  [ -z "$borrados" ] || [ "$borrados" = --con-borrados ] || fallar "$USO"
  ! docker volume inspect "$destino" >/dev/null 2>&1 ||
    fallar "el volumen «$destino» ya existe; usa otro nombre o bórralo tú (docker volume rm) si es de una prueba anterior"
  [ -n "$(listar copias:archivos/actual -R --files-only)" ] || fallar "no hay archivos en la copia (o la clave de cifrado no es la de las copias)"

  docker volume create "$destino" >/dev/null
  decir "restaurando los archivos en el volumen «$destino»"
  VOLUMEN="$destino:/datos" rc copy copias:archivos/actual /datos
  if [ "$borrados" = --con-borrados ]; then
    # Para volver a una base antigua que aún nombra archivos borrados. Primero lo más reciente.
    lista="$(listar copias:archivos/borrados --dirs-only | sort -r)"
    for d in $lista; do
      VOLUMEN="$destino:/datos" rc copy "copias:archivos/borrados/${d%/}" /datos --ignore-existing
    done
  fi
  # La aplicación corre como el usuario 1000; rclone escribe como root.
  docker run --rm -v "$destino:/datos" --entrypoint chown "$RCLONE_IMAGE" -R 1000:1000 /datos
  decir "lista."
}

revisar() {
  local base="${1:-}" volumen="${2:-}" nombrados presentes faltan
  exigir_base_de_pruebas "$base"
  exigir_volumen_de_pruebas "$volumen"
  docker volume inspect "$volumen" >/dev/null 2>&1 || fallar "el volumen «$volumen» no existe"
  db="$(contenedor_base)"
  nombrados="$(sql "$base" 'SELECT DISTINCT "storageRef" FROM "MessageAttachment" WHERE "storageRef" IS NOT NULL' | LC_ALL=C sort)"
  presentes="$(VOLUMEN="$volumen:/datos:ro" rc lsf -R --files-only /datos | LC_ALL=C sort)"
  faltan="$(LC_ALL=C comm -23 <(printf '%s\n' "$nombrados") <(printf '%s\n' "$presentes") | grep . || true)"
  decir "archivos que nombra la base: $(grep -c . <<<"$nombrados" || true)"
  [ -z "$faltan" ] || fallar "faltan $(wc -l <<<"$faltan") archivos; los primeros: $(head -n 5 <<<"$faltan" | tr '\n' ' ')"
  decir "están todos."
}

orden="${1:-}"
[ $# -eq 0 ] || shift
case "$orden" in
  listar | base | archivos | revisar) ;;
  *) fallar "$USO" ;;
esac

# Los nombres peligrosos se rechazan antes de tocar nada.
case "$orden" in
  base) exigir_base_de_pruebas "${2:-}" ;;
  archivos) exigir_volumen_de_pruebas "${1:-}" ;;
esac

cargar_configuracion
[ "$orden" = revisar ] || preparar_destino

case "$orden" in
  listar) listar_copias ;;
  base) restaurar_base "$@" ;;
  archivos) restaurar_archivos "$@" ;;
  revisar) revisar "$@" ;;
esac
