#!/usr/bin/env bash
# Deploy or update Loto on the apps host. Run as root on the host, from /opt/apps/loto
# (which holds this file, compose.yml and loto.caddy). Safe to run again.
#   bash deploy.sh [git-ref]      default: main
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
ref="${1:-main}"
repo=https://github.com/dongquoctien/loto.git

[ -d src/.git ] || git clone --quiet "$repo" src
git -C src fetch --quiet origin
git -C src checkout --quiet --detach "origin/$ref"
echo "source: $(git -C src log --oneline -1)"

if [ ! -f .env ]; then
  (umask 077; printf 'DB_ROOT_PASSWORD=%s\nDB_PASSWORD=%s\nJWT_SECRET=%s\n' \
    "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" "$(openssl rand -hex 48)" > .env)
  echo "new secrets written to $PWD/.env"
fi

docker compose build --quiet
docker compose up -d --wait mysql

sql() { docker compose exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u loto_user -N loto_db'; }
if [ "$(echo "select count(*) from information_schema.tables where table_schema='loto_db'" | sql)" = 0 ]; then
  echo "empty database: creating the schema and the tickets"
  # Production never syncs the schema, so the first start does it once, in development mode.
  docker compose run -d --name loto-schema -e NODE_ENV=development backend >/dev/null
  for _ in $(seq 60); do
    docker logs loto-schema 2>&1 | grep -q "Backend running" && break
    sleep 2
  done
  docker logs loto-schema 2>&1 | grep -q "Backend running" || { docker logs --tail 30 loto-schema; docker rm -f loto-schema; exit 1; }
  docker rm -f loto-schema >/dev/null

  docker build --quiet -f src/Dockerfile.backend --target builder -t loto-seed src >/dev/null
  set -a; . ./.env; set +a
  docker run --rm --network loto_internal -e DB_HOST=loto-mysql -e DB_PORT=3306 -e DB_USERNAME=loto_user \
    -e DB_PASSWORD -e DB_DATABASE=loto_db -w /app/apps/backend loto-seed \
    npx ts-node src/database/seeds/ticket-seed.ts | tail -n 1
  docker rmi loto-seed >/dev/null
fi

# Table added after the first release; production never syncs the schema
sql < src/migrations/2026_12_30_settlement_payments.sql

docker compose up -d --wait

# Nightly database dump, seven kept.
install -d -m 700 backups
cat > /etc/cron.d/loto-backup <<CRON
30 3 * * * root cd $PWD && docker compose exec -T mysql sh -c 'MYSQL_PWD="\$MYSQL_PASSWORD" mysqldump --no-tablespaces --single-transaction -u loto_user loto_db' | gzip > backups/loto-\$(date +\%a).sql.gz
CRON

# The edge: add the site, and put it back as it was if Caddy refuses the file.
site=/opt/apps/edge/apps/loto.caddy
[ -f "$site" ] && cp "$site" loto.caddy.previous
cp loto.caddy "$site"
# A certificate obtained by hand (DNS challenge) wins over Caddy's own while it is here. Delete
# tls/ and run this again to hand the certificate back to Caddy. It does not renew by itself.
if [ -s tls/fullchain.pem ] && [ -s tls/privkey.pem ]; then
  install -d -m 700 /opt/apps/edge/apps/loto-tls
  cp tls/fullchain.pem tls/privkey.pem /opt/apps/edge/apps/loto-tls/
  sed -i 's#^loto.dwapps.online {#&\n\ttls /etc/caddy/apps/loto-tls/fullchain.pem /etc/caddy/apps/loto-tls/privkey.pem#' "$site"
fi
if ! docker exec apps-edge-caddy-1 caddy validate --config /etc/caddy/Caddyfile >/tmp/loto-caddy.log 2>&1; then
  tail -n 15 /tmp/loto-caddy.log
  if [ -f loto.caddy.previous ]; then cp loto.caddy.previous "$site"; else rm -f "$site"; fi
  exit 1
fi
docker exec apps-edge-caddy-1 caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1
docker compose ps --format '{{.Name}} {{.Status}}'
