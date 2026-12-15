#!/bin/sh
# =============================================================================
# WiseTech Point — restauração de backup.
# ATENÇÃO: substitui os dados do banco de destino. Use primeiro em um banco de
# homologação. Exige a confirmação explícita --confirm.
# Uso: restore.sh <arquivo.dump> --confirm
# =============================================================================
set -eu
FILE="${1:-}"
if [ -z "$FILE" ] || [ "${2:-}" != "--confirm" ]; then
  echo "Uso: restore.sh <arquivo.dump> --confirm" >&2
  echo "A restauração substitui os dados do banco ${PGDATABASE:-?} em ${PGHOST:-?}." >&2
  exit 2
fi
if [ -f "$FILE.sha256" ]; then sha256sum -c "$FILE.sha256"; fi
echo "[restore] restaurando $FILE em ${PGDATABASE}@${PGHOST}…"
pg_restore --clean --if-exists --no-owner --single-transaction --dbname="$PGDATABASE" "$FILE"
echo "[restore] concluído."
