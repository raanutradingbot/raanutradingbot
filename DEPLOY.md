# Deploying

## Server, dashboard, API — Oracle Cloud, via the PrakashAnalyser stack

**Railway is gone.** `raanu.up.railway.app` returns "Application not found".
Everything now runs on the Oracle Always Free box that already hosts
PrakashAnalyser, in that project's `docker compose` stack behind its Caddy.

| | |
|---|---|
| Host | `92.5.14.100` (= `prakashanalyser.duckdns.org`) |
| SSH | `ssh -i ~/.ssh/oracle-prakash.key ubuntu@92.5.14.100` — user is **`ubuntu`**, not `opc` |
| Stack | `docker compose` + Caddy at **`~/app`** on the box, owned by the **prakashanalyser** repo |
| Image | this repo's `Dockerfile` |

### Two routes, one container, one Caddy

It is served at **`https://raanu.duckdns.org/`** — its own free DuckDNS
subdomain with its own free Let's Encrypt certificate, both issued by the
same Caddy that already fronts the analyser.

The original path route **`https://prakashanalyser.duckdns.org/raanu/`** is
deliberately kept working. A PWA installed from it would break if the URL
disappeared, and a second route in the same Caddy costs nothing. Note the two
are separate origins, so a browser treats them as two independent installs.

On the path route Caddy strips the `/raanu` prefix before forwarding, so the
FastAPI app always sees ordinary `/api/...` paths and needs no `root_path` on
either route. The dashboard puts the prefix back itself, deriving it from
`location.pathname`, which is why the same container serves both unchanged.

⚠️ **The trailing slash is required.** `BASE` in the dashboard is derived from
`location.pathname`, so `/raanu` (no slash) resolves to the origin root and
every request 404s. The `redir` line below exists for exactly that and must
not be dropped.

### One-time setup on the box

Clone this repo **next to** the analyser so compose can use it as a build
context, and give it the `.env`:

```bash
cd ~ && git clone https://github.com/raanutradingbot/raanutradingbot.git
cd raanutradingbot && cp /path/to/your/.env .env    # never in git
```

⚠️ **The analyser's stack is at `~/app`, not `~/prakashanalyser`.** The repo is
called prakashanalyser; the directory on the box is not. `deploy-oracle.sh`
now detects it (and takes `ANALYSER_DIR` to override), but every path below is
the real one.

In the **prakashanalyser** repo, add the service to `docker-compose.yml`:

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

and add the two routes INSIDE the existing domain block in `Caddyfile`,
leaving its `reverse_proxy app:3000` as the last/catch-all handler:

```
raanu.duckdns.org {
	reverse_proxy raanu:8000
}

prakashanalyser.duckdns.org {
	redir /raanu /raanu/ 308
	handle_path /raanu/* {
		reverse_proxy raanu:8000
	}
	handle {
		reverse_proxy app:3000
	}
}
```

`handle_path` strips the prefix; the bare `handle` keeps every other path on
the Next.js app. Order matters — the catch-all must come last.

### Deploying a change

One command, run on the box — it pulls, rebuilds, reloads Caddy and checks
both routes:

```bash
cd ~/raanutradingbot && ./deploy-oracle.sh
```

By hand, if you want the steps apart:

```bash
ssh -i ~/.ssh/oracle-prakash.key ubuntu@92.5.14.100
cd ~/raanutradingbot && git pull
cd ~/app && docker compose up -d --build raanu && docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile
```

⚠️ `docker compose up -d caddy` alone does **not** reload Caddy: the service
definition has not changed, so an already-running container is left alone, and
the Caddyfile is a read-only bind mount. Reload it explicitly or the route you
just added never goes live.

Check it landed:

```bash
curl -s https://raanu.duckdns.org/api/health \
  -H "Authorization: Bearer $API_READ_TOKEN" | python3 -m json.tool
```

`state.persistent` must be `true` and `state.data_dir` must read `/data`. If
it says `/tmp` the volume did not mount, and the trade log is wiped on every
redeploy — which re-arms the weekly trade limit, resets `kelly.py`'s 30-trade
sample, and makes every closed trade report as `s1`.

### Verified locally

Built the image and ran it behind a real Caddy doing the same
`redir` + `handle_path` as above, on a Docker network:

- `/` kept serving the stand-in for the analyser
- `/raanu` returned 308 to `/raanu/`
- `/raanu/`, `/raanu/api/health`, `/raanu/icons/mark.png`,
  `/raanu/manifest.webmanifest` and `/raanu/sw.js` all returned 200
- in the browser `BASE` resolved to `/raanu/`, `API` to `.../raanu`, and every
  XHR went to `/raanu/api/...`
- container healthy, `data_dir=/data`, `persistent=true`, caches on the volume

Since verified on the box itself: deployed 7 Dec 2026, both routes 200.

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

Done on 7 Dec 2026; these are the steps as they actually are. Google's old
**Setup → API access** page is gone — `/api-access` now redirects to the
console home, and the service account is created in Google Cloud and then
*invited* into Play as an ordinary user.

Everything below must be done signed in as the **personal** Google account
(`prakashooty@…`). The `gcloud` CLI on this Mac is authenticated as the work
account and must never touch this — browser only.

1. **Google Cloud → project `raanubot`** (the same project Firebase/FCM uses,
   so this app has one Google project, not two) →
   **APIs and services → enable `androidpublisher.googleapis.com`**
2. **IAM and admin → Service accounts → Create**: `play-publisher`.
   No project IAM role — Play permissions are granted in Play Console, not IAM.
   It becomes `play-publisher@raanubot.iam.gserviceaccount.com`.
3. On that service account → **Keys → Add key → Create new key → JSON**.
4. **Play Console → Users and permissions → Invite new users**, with that
   email. Under *Give permissions for specific apps* pick `app.raanu.mobile`
   **only**, and tick exactly:
   - *Release apps to testing tracks*
   - *View app information* (ticked by default)

   Leave *Release to production* and *Manage testing tracks and edit tester
   lists* unticked, and leave account admin off. The script cannot use
   production rights, and an account that cannot do a thing cannot do it by
   accident.
5. Move the key somewhere sane:

```bash
mkdir -p ~/.secrets && chmod 700 ~/.secrets
# the download is named after the project, e.g. raanubot-0c4c9d24c419.json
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
