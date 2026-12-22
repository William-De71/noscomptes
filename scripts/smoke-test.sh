#!/usr/bin/env bash
# Essai de démarrage de l'application construite (npm run build) :
#   1. HTTP : base neuve, migrations, données de démonstration, pages principales ;
#   2. HTTPS : certificats générés, vérifiés avec l'autorité locale, redirection.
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
for path in / /transactions /budget /echeances /epargne /objectifs /alertes /bilan /import /reglages /certificat; do
	expect 200 "http://127.0.0.1:3901$path"
done
expect 404 "http://127.0.0.1:3901/certificat/noscomptes-ca.cer"
stop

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
