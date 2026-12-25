#!/usr/bin/env bash
# Essai de démarrage de l'application construite (npm run build) :
#   1. HTTP : base neuve, migrations, données de démonstration, pages principales ;
#   2. mise à jour depuis l'application, avec un faux Watchtower ;
#   3. HTTPS : certificats générés, vérifiés avec l'autorité locale, redirection.
# Utilisé par la CI ; se lance aussi en local : bash scripts/smoke-test.sh
set -euo pipefail

cd "$(dirname "$0")/.."
[ -f build/handler.js ] || { echo "Lance d'abord : npm run build"; exit 1; }

TMP=$(mktemp -d)
PIDS=()
cleanup() { for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; rm -rf "$TMP"; }
trap cleanup EXIT

start() { # start <port> [VAR=valeur…]
	local port=$1; shift
	env DATABASE_PATH="$TMP/demo.db" MIGRATIONS_DIR=drizzle PORT="$port" "$@" node server.js >>"$TMP/server.log" 2>&1 &
	PIDS+=($!)
	for _ in $(seq 1 50); do
		curl -sf -o /dev/null "http://127.0.0.1:$port/health" && return 0
		sleep 0.2
	done
	echo "Le serveur ne démarre pas :"; cat "$TMP/server.log"; exit 1
}
stop() { kill "${PIDS[-1]}"; wait "${PIDS[-1]}" 2>/dev/null || true; unset 'PIDS[-1]'; }
expect() { # expect <code attendu> <url> [options curl…]
	local want=$1 url=$2; shift 2
	local got
	got=$(curl -s -o /dev/null -w '%{http_code}' "$@" "$url")
	if [ "$got" != "$want" ]; then echo "✗ $url : $got (attendu $want)"; cat "$TMP/server.log"; exit 1; fi
	echo "✓ $url → $got"
}

echo "== HTTP"
start 3901
stop
node scripts/demo-data.mjs "$TMP/demo.db"
start 3901
for path in / /transactions /budget /echeances /epargne /objectifs /alertes /bilan /import /reglages /reglages/mises-a-jour /version /certificat; do
	expect 200 "http://127.0.0.1:3901$path"
done
expect 404 "http://127.0.0.1:3901/certificat/noscomptes-ca.cer"
stop

echo "== Mise à jour (faux Watchtower)"
node -e '
const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync(process.argv[1]);
db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run("update", JSON.stringify({ version: "99.0.0" }));
' "$TMP/demo.db" 2>/dev/null
node -e '
require("node:http").createServer((q, r) => {
	const ok = q.method === "POST" && q.url === "/v1/update?async=true" && q.headers.authorization === "Bearer jeton";
	require("node:fs").appendFileSync(process.argv[1], ok ? "ok\n" : "refus\n");
	r.writeHead(ok ? 202 : 401).end();
}).listen(3904, "127.0.0.1");
' "$TMP/watchtower.log" &
PIDS+=($!)
install() { curl -s -X POST -H 'Origin: http://127.0.0.1:3901' -H 'Accept: application/json' -H 'Content-Type: application/x-www-form-urlencoded' "http://127.0.0.1:3901/reglages/mises-a-jour?/installer"; }
UPDATER=(UPDATER_URL=http://127.0.0.1:3904 UPDATER_TOKEN=jeton)
start 3901 "${UPDATER[@]}" NOSCOMPTES_IMAGE=ghcr.io/essai/noscomptes:latest
curl -s http://127.0.0.1:3901/ | grep -q '99.0.0' || { echo "✗ nouvelle version non signalée"; exit 1; }
install | grep -q '"type":"success"' || { echo "✗ mise à jour refusée"; exit 1; }
[ "$(cat "$TMP/watchtower.log")" = ok ] || { echo "✗ Watchtower mal appelé"; exit 1; }
ls "$TMP"/sauvegardes/*-manuelle.db >/dev/null || { echo "✗ pas de sauvegarde avant la mise à jour"; exit 1; }
stop
start 3901 "${UPDATER[@]}" NOSCOMPTES_IMAGE=ghcr.io/essai/noscomptes:1.0.0
install | grep -q '"type":"failure"' || { echo "✗ étiquette figée acceptée"; exit 1; }
stop
echo "✓ version signalée, base sauvegardée, Watchtower appelé une fois"

echo "== HTTPS"
start 3902 TLS_HOSTS=127.0.0.1 APP_PASSWORD=essai
CA="$TMP/tls/ca.crt"
expect 200 "https://127.0.0.1:3902/login" --cacert "$CA"
expect 303 "https://127.0.0.1:3902/" --cacert "$CA"
expect 301 "http://127.0.0.1:3902/budget"
expect 200 "http://127.0.0.1:3902/certificat/noscomptes-ca.cer"
if curl -s -o /dev/null "https://127.0.0.1:3902/login"; then echo "✗ certificat accepté sans l'autorité"; exit 1; fi
echo "✓ certificat refusé sans l'autorité locale"
stop

if grep -qi "error" "$TMP/server.log"; then echo "Erreurs dans le journal :"; grep -i error "$TMP/server.log"; exit 1; fi
echo "Tout est bon."
