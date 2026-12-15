#!/bin/sh
# Executa o backup periodicamente (serviço "backup" do Docker Compose).
set -eu
INTERVAL_HOURS="${BACKUP_INTERVAL_HOURS:-24}"
echo "[backup] agendado a cada ${INTERVAL_HOURS}h; retenção de ${BACKUP_RETENTION_DAYS:-30} dias"
until pg_isready -q; do sleep 2; done
while true; do
  /scripts/backup.sh || echo "[backup] FALHA no backup — verifique os logs" >&2
  sleep "$((INTERVAL_HOURS * 3600))"
done
