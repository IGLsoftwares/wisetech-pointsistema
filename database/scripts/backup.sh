#!/bin/sh
# =============================================================================
# WiseTech Point — backup do PostgreSQL (formato custom do pg_dump, compactado)
# Uso: backup.sh            (lê PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE)
# Variáveis: BACKUP_DIR (padrão /backups), BACKUP_RETENTION_DAYS (padrão 30)
# =============================================================================
set -eu
BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION="${BACKUP_RETENTION_DAYS:-30}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
FILE="$BACKUP_DIR/wisetech_point_${STAMP}.dump"
mkdir -p "$BACKUP_DIR"
echo "[backup] iniciando: $FILE"
pg_dump --format=custom --compress=9 --no-owner --file="$FILE.partial"
# Verificação de integridade: o arquivo precisa ser legível pelo pg_restore.
pg_restore --list "$FILE.partial" > /dev/null
mv "$FILE.partial" "$FILE"
sha256sum "$FILE" > "$FILE.sha256"
echo "[backup] concluído: $(du -h "$FILE" | cut -f1)"
# Política de retenção
find "$BACKUP_DIR" -name 'wisetech_point_*.dump*' -type f -mtime "+$RETENTION" -print -delete | sed 's/^/[backup] removido (retenção): /'
