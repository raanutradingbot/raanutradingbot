#!/usr/bin/env bash
# deploy-oracle.sh — run ON the Oracle box, from anywhere.
#
# Adds RaanuTradingBot to the PrakashAnalyser docker compose stack and serves
# it behind the analyser's existing Caddy, on two routes:
#   https://$RAANU_DOMAIN/          — its own subdomain, its own free cert
#   https://<analyser-domain>/raanu/ — the original path route, kept alive
# The path route stays because a PWA installed from it would break if the URL
# vanished, and an extra route costs nothing.
#
# The analyser is LIVE on this box. Every edit here is backed up, the Caddy
# config is validated BEFORE anything is reloaded, and a failed validation
# rolls back and exits without touching the running stack. Re-running is safe:
# each edit is skipped if already applied.

set -euo pipefail

# The analyser's compose stack. It is NOT at ~/prakashanalyser — on the box it
# lives at ~/app, and hardcoding the repo's name sent the first real run of
# this script straight into "No analyser checkout" before it did anything.
# So: honour ANALYSER_DIR, else pick the first candidate that actually holds
# both a compose file and a Caddyfile, else fall back so the error below can
# still name a path.
ANALYSER="${ANALYSER_DIR:-}"
if [ -z "$ANALYSER" ]; then
  for _cand in "$HOME/app" "$HOME/prakashanalyser" "$HOME/analyser"; do
    if [ -f "$_cand/docker-compose.yml" ] && [ -f "$_cand/Caddyfile" ]; then
      ANALYSER="$_cand"; break
    fi
  done
  ANALYSER="${ANALYSER:-$HOME/app}"
fi
BOT="${BOT_DIR:-$HOME/raanutradingbot}"
REPO="https://github.com/raanutradingbot/raanutradingbot.git"
RAANU_DOMAIN="${RAANU_DOMAIN:-raanu.duckdns.org}"
STAMP="$(date +%Y%m%d-%H%M%S)"

say()  { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
die()  { printf '\n\033[31mFAILED: %s\033[0m\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- preflight
say "Preflight"
[ -d "$ANALYSER" ] || die "No analyser checkout at $ANALYSER (set ANALYSER_DIR)"
[ -f "$ANALYSER/docker-compose.yml" ] || die "No docker-compose.yml in $ANALYSER"
[ -f "$ANALYSER/Caddyfile" ] || die "No Caddyfile in $ANALYSER"
command -v docker >/dev/null || die "docker not installed"
docker compose version >/dev/null 2>&1 || die "docker compose v2 not available"
echo "  analyser: $ANALYSER"

# ---------------------------------------------------------------- the code
say "Bot checkout"
if [ -d "$BOT/.git" ]; then
  git -C "$BOT" pull --ff-only
else
  git clone "$REPO" "$BOT"
fi
echo "  at $(git -C "$BOT" rev-parse --short HEAD)"

# The .env is NOT in git and the service will not start usefully without it.
if [ ! -f "$BOT/.env" ]; then
  die "$BOT/.env is missing.
       Copy it up first:  scp -i ~/.ssh/oracle-prakash.key .env ubuntu@<ip>:~/raanutradingbot/.env
       It needs at minimum ALPACA_API_KEY, ALPACA_SECRET_KEY, API_READ_TOKEN and TRADE_PIN."
fi
chmod 600 "$BOT/.env"

# ---------------------------------------------------------------- compose
say "docker-compose.yml"
cd "$ANALYSER"
if grep -qE '^\s{2}raanu:' docker-compose.yml; then
  echo "  raanu service already present — leaving it alone"
else
  cp docker-compose.yml "docker-compose.yml.bak-$STAMP"
  python3 - "$BOT" <<'PY'
import re, sys, pathlib
bot = sys.argv[1]
p = pathlib.Path("docker-compose.yml")
s = p.read_text()

service = f"""
  raanu:
    build: {bot}
    restart: unless-stopped
    expose:
      - "8000"
    env_file:
      - {bot}/.env
    environment:
      - PORT=8000
      - DATA_DIR=/data
    volumes:
      - raanu_data:/data
"""
# insert before the top-level volumes: block, else append
m = re.search(r"^volumes:\s*$", s, re.M)
if m:
    s = s[:m.start()] + service.lstrip("\n") + "\n" + s[m.start():]
else:
    s = s.rstrip("\n") + "\n" + service + "\nvolumes:\n"

# caddy must wait for it, same as it waits for app
s = re.sub(r"(depends_on:\n(?:\s+- \w+\n)+)",
           lambda mm: mm.group(1) if "raanu" in mm.group(1) else mm.group(1) + "      - raanu\n",
           s, count=1)

# register the named volume
if re.search(r"^\s+raanu_data:\s*$", s, re.M) is None:
    s = re.sub(r"^volumes:\s*$", "volumes:\n  raanu_data:", s, count=1, flags=re.M)

p.write_text(s)
print("  raanu service added")
PY
fi

docker compose config >/dev/null 2>&1 || {
  [ -f "docker-compose.yml.bak-$STAMP" ] && mv "docker-compose.yml.bak-$STAMP" docker-compose.yml
  die "compose file invalid after edit — rolled back, nothing changed"
}
echo "  compose config valid"

# ---------------------------------------------------------------- caddy
say "Caddyfile"
if grep -q "handle_path /raanu/\*" Caddyfile; then
  echo "  /raanu route already present — leaving it alone"
else
  cp Caddyfile "Caddyfile.bak-$STAMP"
  python3 - <<'PY'
import re, pathlib
p = pathlib.Path("Caddyfile"); s = p.read_text()

# Find the first site block's opening brace and its matching close.
m = re.search(r"^([^\s#{][^\n{]*)\{\s*$", s, re.M)
if not m:
    raise SystemExit("could not find a site block in the Caddyfile")
start = m.end()
depth, i = 1, start
while i < len(s) and depth:
    if s[i] == "{": depth += 1
    elif s[i] == "}": depth -= 1
    i += 1
close = i - 1
body = s[start:close]

if "reverse_proxy app:3000" not in body:
    raise SystemExit("first site block does not proxy app:3000 — refusing to guess")

# Wrap the existing catch-all so it stays LAST, and put /raanu ahead of it.
new_body = body.replace("reverse_proxy app:3000",
                        "handle {\n\t\treverse_proxy app:3000\n\t}")
new_body = ("\n\tredir /raanu /raanu/ 308"
            "\n\thandle_path /raanu/* {"
            "\n\t\treverse_proxy raanu:8000"
            "\n\t}\n" + new_body)
p.write_text(s[:start] + new_body + s[close:])
print("  /raanu route added ahead of the catch-all")
PY
fi

# Its own subdomain, as a second site block. Skipped when the name does not
# resolve here: Caddy would then fail ACME on every reload and burn Let's
# Encrypt rate limits for a host that is not ours.
if grep -q "^${RAANU_DOMAIN}" Caddyfile; then
  echo "  $RAANU_DOMAIN block already present"
elif ! getent hosts "$RAANU_DOMAIN" >/dev/null 2>&1; then
  echo "  $RAANU_DOMAIN does not resolve — skipping its site block"
else
  [ -f "Caddyfile.bak-$STAMP" ] || cp Caddyfile "Caddyfile.bak-$STAMP"
  printf '\n%s {\n\treverse_proxy raanu:8000\n}\n' "$RAANU_DOMAIN" >> Caddyfile
  echo "  $RAANU_DOMAIN block added"
fi

# Validate BEFORE reloading. A bad Caddyfile takes the analyser's HTTPS down.
if ! docker run --rm -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" \
      caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1; then
  [ -f "Caddyfile.bak-$STAMP" ] && mv "Caddyfile.bak-$STAMP" Caddyfile
  die "Caddyfile invalid after edit — rolled back, the analyser is untouched"
fi
echo "  Caddyfile valid"

# ---------------------------------------------------------------- deploy
say "Build and start"
docker compose up -d --build raanu
docker compose up -d caddy

# `up -d` leaves an already-running container alone when the service definition
# itself did not change — and the Caddyfile is a read-only bind mount, so the
# route added above would never reach the running proxy. Reload it explicitly.
# This was hit on the first real deploy: every check passed, the container was
# healthy, and /raanu/ still fell through to the analyser's catch-all and 404ed.
docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 \
  || docker compose restart caddy

say "Verify"
sleep 12
DOMAIN="$(grep -m1 -oE '^[a-z0-9.-]+\.[a-z]{2,}' Caddyfile || echo localhost)"
echo "  domain: $DOMAIN"
docker compose ps raanu
code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 90 "https://$RAANU_DOMAIN/" || echo 000)
echo "  GET https://$RAANU_DOMAIN/  -> $code"
echo "  GET https://$DOMAIN/raanu/  -> $(curl -s -o /dev/null -w '%{http_code}' --max-time 90 "https://$DOMAIN/raanu/" || echo 000)  (path route)"
echo "  GET https://$DOMAIN/        -> $(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "https://$DOMAIN/" || echo 000)  (analyser must still be 200)"

if [ "$code" = "200" ]; then
  say "Done — https://$RAANU_DOMAIN/  (also https://$DOMAIN/raanu/)"
  echo "  Check persistence:"
  echo "    curl -s https://$RAANU_DOMAIN/api/health -H \"Authorization: Bearer \$API_READ_TOKEN\" | python3 -m json.tool"
  echo "  state.data_dir must read /data and state.persistent must be true."
else
  echo
  echo "  Not serving yet. Logs:  docker compose logs --tail=50 raanu"
  echo "  Backups from this run:  *.bak-$STAMP"
fi
