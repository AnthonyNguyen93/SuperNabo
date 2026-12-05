#!/usr/bin/env bash
set -euo pipefail
export NEXT_TELEMETRY_DISABLED=1
# Ignore any deployment credentials inherited from a shell or .env file.
export VERCEL='' VERCEL_ENV='' GMAIL_USER='' GMAIL_APP_PASSWORD='' GMAIL_BANK_SENDERS=''
export GMAIL_USER_2='' GMAIL_APP_PASSWORD_2='' GMAIL_IMPORT_FROM=''
export APP_ACCESS_MODE='' APP_PASSCODE_HASH='' APP_SESSION_SECRET=''
export UPSTASH_REDIS_REST_URL='' UPSTASH_REDIS_REST_TOKEN='' KV_REST_API_URL='' KV_REST_API_TOKEN=''
export STORAGE_KV_REST_API_URL='' STORAGE_KV_REST_API_TOKEN='' STORAGE_REST_API_URL='' STORAGE_REST_API_TOKEN='' STORAGE_URL='' STORAGE_TOKEN=''
export VAPID_PUBLIC_KEY='' VAPID_PRIVATE_KEY='' VAPID_SUBJECT='' CRON_SECRET='' WEBHOOK_API_KEY=''

npm ci --ignore-scripts --no-audit --no-fund
shopt -s nullglob
tests=(scripts/test-*.cjs)
if (( ${#tests[@]} == 0 )); then
  echo 'No test scripts found.' >&2
  exit 1
fi
for test in "${tests[@]}"; do
  case "$test" in
    scripts/test-notebook-api.cjs|scripts/test-round1-auth-http.cjs) continue ;;
  esac
  node "$test"
done
parser_output=$(node scripts/test-parser.js 2>&1)
printf '%s\n' "$parser_output"
if [[ "$parser_output" == *'[FAIL]'* ]]; then
  exit 1
fi

# HTTP tests use an isolated local family and dummy values. Nothing uses production credentials.
verify_port=3015
scratch=$(mktemp -d)
server=''
cleanup() {
  if [[ -n "$server" ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
    server=''
  fi
}
trap 'cleanup; rm -rf "$scratch"' EXIT
wait_for_server() {
  for attempt in {1..60}; do
    if ! kill -0 "$server" 2>/dev/null; then break; fi
    if [[ "$(curl --silent --output /dev/null --max-time 1 --write-out '%{http_code}' "http://127.0.0.1:$verify_port/api/auth/session")" == "$1" ]]; then
      return
    fi
    sleep 1
  done
  cat "$scratch/server.log" >&2
  return 1
}

DATA_SANDBOX=false npm run build
npx --no-install tsc --noEmit
test_pin_hash=$(printf '%s' 246813 | node scripts/hash-app-pin.cjs)
DATA_SANDBOX=false APP_PASSCODE_HASH="$test_pin_hash" APP_SESSION_SECRET=actions-isolated-validation-key-only-01 \
  APP_FAMILY_CODE=ROUND1-AUTH-TEST WEBHOOK_API_KEY=round-one-local-test-webhook-key-only \
  CRON_SECRET=standalone-local-gmail-cron-test-key-only \
  ./node_modules/.bin/next start --hostname 127.0.0.1 --port "$verify_port" >"$scratch/server.log" 2>&1 &
server=$!
wait_for_server 401
node scripts/test-round1-auth-http.cjs "http://127.0.0.1:$verify_port"
cleanup

DATA_SANDBOX=false APP_ACCESS_MODE=open APP_FAMILY_CODE=ROUND1-AUTH-TEST \
  WEBHOOK_API_KEY=round-one-local-test-webhook-key-only CRON_SECRET=standalone-local-gmail-cron-test-key-only \
  ./node_modules/.bin/next start --hostname 127.0.0.1 --port "$verify_port" >"$scratch/server.log" 2>&1 &
server=$!
wait_for_server 200
node scripts/test-round1-auth-http.cjs "http://127.0.0.1:$verify_port" --open
cleanup

DATA_SANDBOX=true npm run build
npx --no-install tsc --noEmit
DATA_SANDBOX=true ./node_modules/.bin/next start --hostname 127.0.0.1 --port "$verify_port" >"$scratch/server.log" 2>&1 &
server=$!
wait_for_server 200
node scripts/test-notebook-api.cjs "http://127.0.0.1:$verify_port"
