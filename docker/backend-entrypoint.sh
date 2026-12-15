#!/bin/sh
# Aplica migrations pendentes (operação não destrutiva) e inicia a API.
set -e
echo "[wisetech-point] aplicando migrations…"
npx prisma migrate deploy
if [ "${RUN_DEMO_SEED:-false}" = "true" ]; then
  echo "[wisetech-point] RUN_DEMO_SEED=true — aplicando seed de DEMONSTRAÇÃO"
  node dist-seed/prisma/seed.js
fi
exec node dist/main.js
