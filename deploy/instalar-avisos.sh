#!/usr/bin/env bash
#
# Prende los avisos del pedido: crea la base de NexoTienda y las dos variables que faltan.
#
#   sudo bash /opt/nexotienda/deploy/instalar-avisos.sh
#
# Se corre una vez, después de deploy.sh. Correrlo de nuevo no rompe nada: no pisa variables
# ni borra datos. No toca las bases de NexoPOS ni de ClubPay, que están en el mismo PostgreSQL.

set -euo pipefail

APP_USER=nexotienda
APP_DIR=/opt/nexotienda
ENV_FILE="$APP_DIR/.env"
BASE=nexotienda
ROL=nexotienda

fail() { echo; echo "✖ $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Corré esto con sudo."
[[ -f "$ENV_FILE" ]] || fail "No está $ENV_FILE. Primero deploy.sh."
[[ -f "$APP_DIR/backend/dist/migrar.js" ]] || fail "La API de este servidor es anterior a los avisos. Primero deploy.sh."
command -v psql >/dev/null || fail "No está psql en este servidor."

# Desde /: el usuario postgres no puede entrar a cualquier carpeta, y psql se queja.
pg() { (cd / && sudo -u postgres psql -v ON_ERROR_STOP=1 -qAt "$@"); }
pg -c 'SELECT 1' >/dev/null || fail "No se pudo entrar a PostgreSQL como postgres."

tiene() { grep -qE "^$1=.+" "$ENV_FILE"; }
# Una línea vacía de antes le ganaría o no según el orden: se saca.
poner() {
  sed -i "/^$1=\s*$/d" "$ENV_FILE"
  [[ -z "$(tail -c1 "$ENV_FILE")" ]] || echo >> "$ENV_FILE"
  echo "$1=$2" >> "$ENV_FILE"
}

echo "══ 1/3 · Base ═══════════════════════════════════════════════════"
if tiene NEXOTIENDA_DATABASE_URL; then
  echo "  NEXOTIENDA_DATABASE_URL ya está, no se toca"
else
  if [[ "$(pg -c "SELECT 1 FROM pg_roles WHERE rolname = '$ROL'")" == 1 ||
        "$(pg -c "SELECT 1 FROM pg_database WHERE datname = '$BASE'")" == 1 ]]; then
    fail "Ya hay un usuario o una base «$BASE» en PostgreSQL y no está en el .env. No se tocó nada: hay que mirar de quién es."
  fi
  CLAVE=$(openssl rand -hex 24)
  PUERTO=$(pg -c 'SHOW port')
  # Por la entrada estándar: en los argumentos la clave se vería con `ps`.
  pg <<SQL
CREATE ROLE $ROL LOGIN PASSWORD '$CLAVE' NOSUPERUSER NOCREATEDB NOCREATEROLE CONNECTION LIMIT 20;
SQL
  pg -c "CREATE DATABASE $BASE OWNER $ROL"
  pg -c "REVOKE ALL ON DATABASE $BASE FROM PUBLIC"
  poner NEXOTIENDA_DATABASE_URL "postgres://$ROL:$CLAVE@127.0.0.1:$PUERTO/$BASE"
  echo "  base «$BASE» creada, con su propio usuario"
fi

echo "══ 2/3 · Secreto con NexoPOS ════════════════════════════════════"
if tiene NEXOPOS_WEBHOOK_SECRET; then
  echo "  NEXOPOS_WEBHOOK_SECRET ya está, no se toca"
else
  poner NEXOPOS_WEBHOOK_SECRET "$(openssl rand -hex 32)"
  echo "  secreto generado"
fi
chown "$APP_USER:$APP_USER" "$ENV_FILE"
chmod 600 "$ENV_FILE"

echo "══ 3/3 · Tablas y API ═══════════════════════════════════════════"
sudo -u "$APP_USER" bash -c "cd $APP_DIR/backend && node --env-file=$ENV_FILE dist/migrar.js" \
  || fail "No se pudieron crear las tablas. La API sigue andando como estaba, sin avisos."
systemctl restart nexotienda-api

PUERTO_API=$(sed -n 's/^API_PORT=\([0-9][0-9]*\).*/\1/p' "$ENV_FILE" | tail -1)
PUERTO_API=${PUERTO_API:-3101}
for _ in 1 2 3 4 5 6 7 8 9 10; do
  R=$(curl -fs -m 2 "http://127.0.0.1:${PUERTO_API}/v1/app/version" || true)
  [[ -n "$R" ]] && break
  sleep 1
done
[[ "$R" == *'"avisos":true'* ]] || {
  journalctl -u nexotienda-api -n 20 --no-pager
  fail "La API contestó «$R»: los avisos no quedaron prendidos. El log está arriba."
}

echo
echo "✔ La API ya puede recibir avisos."
echo
echo "  Falta decirle a NexoPOS a dónde mandarlos. En el .env de su backend:"
echo
echo "    NEXOTIENDA_WEBHOOK_URL=http://127.0.0.1:${PUERTO_API}/webhooks/nexopos"
echo "    NEXOTIENDA_WEBHOOK_SECRET=   ← el valor de NEXOPOS_WEBHOOK_SECRET de $ENV_FILE"
echo
echo "  Para verlo:  sudo grep NEXOPOS_WEBHOOK_SECRET $ENV_FILE"
echo "  Y reiniciar el backend de NexoPOS."
echo
