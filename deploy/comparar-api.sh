#!/usr/bin/env bash
#
# Compara lo que contesta NexoPOS contra lo que contesta nuestra API. Solo lee.
# Se corre antes de prender NEXOTIENDA_API_URL.
#
#   sudo bash /opt/nexotienda/deploy/comparar-api.sh jure-hnos-srl morrison
#
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Ejecutar como root: sudo bash $0 <comercio o pueblo>…" >&2; exit 1; }
[[ $# -gt 0 ]] || { echo "Uso: sudo bash $0 <comercio o pueblo>…" >&2; exit 1; }

# systemd lee el .env igual que para los servicios, y las claves no pasan por la pantalla.
exec systemd-run --quiet --pipe --wait --collect \
  -p User=nexotienda -p EnvironmentFile=/opt/nexotienda/.env \
  -p WorkingDirectory=/opt/nexotienda/backend \
  /usr/bin/node dist/comparar.js "$@"
