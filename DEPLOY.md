# Deploying

## Server, dashboard, API — Oracle Cloud, via the PrakashAnalyser stack

**Railway is gone.** `raanu.up.railway.app` returns "Application not found".
Everything now runs on the Oracle Always Free box that already hosts
PrakashAnalyser, in that project's `docker compose` stack behind its Caddy.

| | |
|---|---|
| Host | `92.5.14.100` (= `prakashanalyser.duckdns.org`) |
| SSH | `ssh -i ~/.ssh/oracle-prakash.key ubuntu@92.5.14.100` — user is **`ubuntu`**, not `opc` |
| Stack | `docker compose` + Caddy, owned by the **prakashanalyser** repo |
| Image | this repo's `Dockerfile` |

⚠️ **It needs its OWN SUBDOMAIN, not a path.** The dashboard sets
`const API = location.origin` and loads its assets from absolute roots
(`/icons/...`, `/manifest.webmanifest`). Behind `/calls` every asset and every
API call would 404. Point a second DuckDNS name at the same IP.

### One-time setup on the box

Clone this repo **next to** the analyser so compose can use it as a build
context, and give it the `.env`:

```bash
cd ~ && git clone https://github.com/raanutradingbot/raanutradingbot.git
cd raanutradingbot && cp /path/to/your/.env .env    # never in git
```

Then in the **prakashanalyser** repo, add the service to
`docker-compose.yml`:

```yaml
  raanu:
    build: ../raanutradingbot
    restart: unless-stopped
    expose:
      - "8000"
    env_file:
      - ../raanutradingbot/.env
    environment:
      - PORT=8000
      - DATA_DIR=/data
    volumes:
      - raanu_data:/data        # add `raanu_data:` under the top-level `volumes:`
```

and the route to its `Caddyfile`, leaving the existing block untouched:

```
raanubot.duckdns.org {
	reverse_proxy raanu:8000
}
```

Caddy requests the certificate itself on first start, provided the DNS name
already points at the box.

### Deploying a change

```bash
ssh -i ~/.ssh/oracle-prakash.key ubuntu@92.5.14.100
cd ~/raanutradingbot && git pull
cd ~/prakashanalyser && docker compose up -d --build raanu
```

Check it landed:

```bash
curl -s https://raanubot.duckdns.org/api/health \
  -H "Authorization: Bearer $API_READ_TOKEN" | python3 -m json.tool
```

`state.persistent` must be `true` and `state.data_dir` must read `/data`. If
it says `/tmp` the volume did not mount, and the trade log is wiped on every
redeploy — which re-arms the weekly trade limit, resets `kelly.py`'s 30-trade
sample, and makes every closed trade report as `s1`.

### Verified locally

The image builds and runs: container healthy, `/`, `/api/health` and
`/api/recommendations` all 200, `data_dir=/data`, `persistent=true`, and the
caches land on the mounted volume. What is **not** verified is the box itself
— no one has run this on Oracle yet.

## Android app — one command

```bash
./deploy-mobile.sh
```

Bumps the version code, builds the bundle, verifies it, uploads it to Play
internal testing. `--build` stops after the build if you only want the file.

It exists because every step of doing this by hand went wrong at least once:

- a release signed with the **debug key** (Play rejects it, with an error that
  names the symptom and not the cause)
- a version code that **reverted on `expo prebuild`**, because it lived only in
  `build.gradle` and not in `app.json`
- **three bundles stacked in one release**, which Play errors on as "completely
  shadowed" and refuses to roll out

The script checks all three: it writes the version code to both files, asserts
the built bundle carries the release certificate, and sets the track's version
list explicitly so a release can only ever contain one.

It targets the **internal** track and nothing else. Production has a
12-tester/14-day gate and unresolved regulatory questions about a public
stock-signal app; that must never be reachable by a script.

### One-time setup for the upload step

Until this is done, `./deploy-mobile.sh` builds and verifies, then tells you the
bundle is on your Desktop to upload by hand. Only the account owner can do this.

1. **Play Console → Setup → API access** → link a Google Cloud project
2. **Create a service account** (it hands you off to Google Cloud) →
   **Keys → Add key → JSON** → download
3. Back in **Play Console → Users and permissions**, find the service account
   and grant it, for `app.raanu.mobile` only:
   - *Release to testing tracks*
   - *View app information*
   Do **not** grant production release rights. The script cannot use them, and
   an account that cannot do a thing cannot do it by accident.
4. Move the key somewhere sane:

```bash
mkdir -p ~/.secrets && chmod 700 ~/.secrets
mv ~/Downloads/<the-key>.json ~/.secrets/play-service-account.json
chmod 600 ~/.secrets/play-service-account.json
```

Override the path with `PLAY_SERVICE_ACCOUNT_JSON` if you keep it elsewhere.

Permissions can take a few minutes to propagate; a 401 on the first run usually
means "too soon", not "wrong key".

## What is deliberately NOT automated

**iOS.** APNs auth keys are issued only to paid Apple Developer Program members
($99/year, recurring), so there is nothing to automate until that is a decision
that has been made. See the iPhone section in `CLAUDE.md`.

**Production releases on Play.** See above.

**`ALPACA_MODE`.** Stays `paper`. No script touches it.
