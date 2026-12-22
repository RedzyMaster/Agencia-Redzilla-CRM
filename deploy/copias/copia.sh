#!/usr/bin/env bash
# Copia de seguridad de Redzilla a un almacenamiento externo cifrado (S7).
# Uso: copia.sh base | archivos | todo
. "$(dirname "$0")/comun.sh"

trabajo="${1:-}"
case "$trabajo" in
  base) aviso_var=COPIAS_AVISO_BASE_URL ;;
  archivos) aviso_var=COPIAS_AVISO_ARCHIVOS_URL ;;
  todo)
    codigo=0
    bash "$0" base || codigo=1
    bash "$0" archivos || codigo=1
    exit "$codigo"
    ;;
  *) fallar "uso: copia.sh base | archivos | todo" ;;
esac

cargar_configuracion
exigir "$aviso_var"

# Aviso a Healthchecks: /start al empezar, sin sufijo si salió bien, /fail si falló. Si además el servidor
# está apagado y no llega nada, Healthchecks avisa por su cuenta. Un aviso que no sale no daña la copia.
avisar() {
  curl -fsS -m 10 --retry 3 -o /dev/null "${!aviso_var}${1:-}" || decir "no se pudo enviar el aviso"
}

temporal=""
db=""
al_salir() {
  local codigo=$?
  [ -z "$temporal" ] || docker exec "$db" rm -f "$temporal" >/dev/null 2>&1 || true
  if [ "$codigo" -ne 0 ]; then
    decir "la copia de $trabajo FALLÓ" >&2
    avisar /fail
  fi
}
trap al_salir EXIT

# No dejar que dos copias del mismo tipo se pisen (p. ej. una muy lenta y la siguiente del cron).
if command -v flock >/dev/null; then
  exec 9>"${TMPDIR:-/tmp}/redzy-copia-$trabajo.lock"
  flock -n 9 || fallar "ya hay una copia de $trabajo en curso"
fi

avisar /start
preparar_destino

copiar_base() {
  local hoy mes nombre tamano subido corte f
  db="$(contenedor_base)"
  hoy="$(fecha now)"
  mes="${hoy%-*}"
  nombre="redzy-$(fecha now '+%F_%H%M%S').dump"
  temporal="/tmp/$nombre"

  decir "copiando la base desde $db"
  docker exec "$db" pg_dump -U redzy -d redzy -Fc -f "$temporal"
  docker exec "$db" pg_restore --list "$temporal" >/dev/null
  tamano="$(docker exec "$db" stat -c %s "$temporal")"
  docker exec "$db" cat "$temporal" | rc rcat "copias:base/frecuente/$nombre"
  subido="$(rc lsf "copias:base/frecuente/$nombre" --format s)"
  [ "$subido" = "$tamano" ] || fallar "la copia subida pesa «$subido» y la original «$tamano»"

  # La primera del día y la primera del mes se guardan aparte, con más plazo.
  [ -n "$(listar "copias:base/diaria/redzy-$hoy.dump")" ] ||
    rc copyto "copias:base/frecuente/$nombre" "copias:base/diaria/redzy-$hoy.dump"
  [ -n "$(listar "copias:base/mensual/redzy-$mes.dump")" ] ||
    rc copyto "copias:base/frecuente/$nombre" "copias:base/mensual/redzy-$mes.dump"

  # Retención, solo después de tener una copia nueva buena: 7 días, 30 días y 6 meses.
  borrar_antiguas frecuente "$(fecha '-7 days')"
  borrar_antiguas diaria "$(fecha '-30 days')"
  borrar_antiguas mensual "$(fecha "$mes-01 -6 months" '+%Y-%m')"
  decir "base copiada: $nombre ($tamano bytes)"
}

# borrar_antiguas <carpeta> <corte>: borra las copias cuya fecha (en el nombre) es anterior al corte.
borrar_antiguas() {
  local carpeta="$1" corte="$2" f cuando lista
  lista="$(listar "copias:base/$carpeta")"
  for f in $lista; do
    cuando="${f#redzy-}"
    cuando="${cuando:0:${#corte}}"
    if [[ "$cuando" =~ ^[0-9]{4}- && "$cuando" < "$corte" ]]; then
      rc deletefile "copias:base/$carpeta/$f"
    fi
  done
}

copiar_archivos() {
  local volumen hay guardados corte d lista
  volumen="$(volumen_archivos)"
  decir "copiando los archivos del volumen $volumen"

  hay="$(VOLUMEN="$volumen:/datos:ro" rc lsf -R --files-only /datos)"
  guardados="$(listar copias:archivos/actual -R --files-only)"
  # Un volumen vacío cuando antes había archivos es casi seguro el volumen equivocado.
  [ -n "$hay" ] || [ -z "$guardados" ] || fallar "el volumen no tiene archivos pero la copia sí; no se toca nada"

  # Solo sube lo nuevo. Lo borrado o cambiado no se pierde: pasa a «borrados/<fecha de hoy>».
  VOLUMEN="$volumen:/datos:ro" rc sync /datos copias:archivos/actual \
    --backup-dir "copias:archivos/borrados/$(fecha now)" \
    --max-delete "${COPIAS_MAX_BORRADOS:-500}"

  corte="$(fecha '-30 days')"
  lista="$(listar copias:archivos/borrados --dirs-only)"
  for d in $lista; do
    d="${d%/}"
    if [[ "$d" < "$corte" ]]; then
      rc purge "copias:archivos/borrados/$d"
    fi
  done
  decir "archivos copiados: $(grep -c . <<<"$hay" || true)"
}

"copiar_$trabajo"
avisar
