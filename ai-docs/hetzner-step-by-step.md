# Deploying to Hetzner, step by step

Status: checklist for the first deployment on one Hetzner Cloud VPS with the self-hosted
PostgreSQL in [`deploy/db/`](../deploy/db/). Neither stack has run on a real server yet, so
expect to fix small things on the way. The reasoning, the launch gates and the release
procedure are in [first-deployment-guide.md](first-deployment-guide.md); this file is the
order of operations. Lines starting with `$` run on the **server** unless marked *(laptop)*.

Use synthetic data until Part 6 is done. Do not import real accounting data before it.

## Part 1 — Domain and Google sign-in (laptop, browser)

1. Register a domain (any registrar). Pick the hostname, for example `app.example.com`.
2. In Google Cloud Console, **APIs & Services → Credentials → Create credentials → OAuth
   client ID → Web application**. Under *Authorized JavaScript origins* add exactly
   `https://app.example.com` (no trailing slash, no path). Save, and copy the **client ID**.
   The app uses no client secret.
3. Keep the hostname and the client ID at hand for Part 4.

## Part 2 — Create the Hetzner server

1. Hetzner Console → new project → **Add server**.
   - Location: an EU one. Image: Ubuntu LTS. Type: a shared-vCPU plan with **4 GB RAM or more**
     (the Angular build runs on the server; with less, add swap below).
   - Networking: keep the public IPv4. Add your **SSH key**; do not use a password login.
2. **Firewall** (Hetzner Console → Firewalls → create, apply to the server). Inbound only:
   22/tcp, 80/tcp, 443/tcp, 443/udp. This filters before traffic reaches the host, so it also
   covers ports Docker publishes, which `ufw` does not.
3. Optional: enable Hetzner backups. They are not a Postgres backup (Part 6 is).
4. Note the server's IPv4 address.

## Part 3 — DNS

At your registrar (or its DNS), add an **A** record: `app` → the server's IPv4 (plus an
**AAAA** to its IPv6 only if you want IPv6).

- If the DNS is on Cloudflare, set the record to **DNS only** (grey cloud), not proxied. Caddy
  must reach Let's Encrypt directly from the server.
- Check from your laptop: `dig +short app.example.com` *(laptop)* must print the server's IP.
  Wait for this before Part 5, or the certificate request fails.

## Part 4 — Prepare the server

```sh
$ ssh root@<server-ip>                         # first login only
$ apt update && apt upgrade -y
$ adduser deploy                               # a non-root user for everything below
$ usermod -aG sudo,docker deploy               # docker group is root-equivalent: it is your own box
```

Docker Engine with the Compose plugin (official convenience script):

```sh
$ curl -fsSL https://get.docker.com | sh
$ usermod -aG docker deploy
```

Give `deploy` your SSH key, then lock down root and passwords:

```sh
$ rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy
$ sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/; s/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
$ systemctl reload ssh
```

Open a **second** terminal and confirm `ssh deploy@<server-ip>` works *before* closing the
first one. From here on, work as `deploy`.

Only if the server has under 4 GB of RAM, add swap:

```sh
$ sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

Backup folder and the code:

```sh
$ sudo mkdir -p /var/backups/gestoria && sudo chmod 700 /var/backups/gestoria
$ git clone git@github.com:fugrusha/gestoria-app.git ~/gestoria-app   # private repo: add a read-only deploy key first
$ cd ~/gestoria-app
```

## Part 5 — Configure and start

All commands from `~/gestoria-app`. Create the three untracked files from their templates
and restrict them:

```sh
$ cp deploy/.env.example deploy/.env
$ cp deploy/api.env.example deploy/api.env
$ cp deploy/db/db.env.example deploy/db/db.env
$ chmod 600 deploy/.env deploy/api.env deploy/db/db.env
$ openssl rand -hex 24      # -> POSTGRES_PASSWORD (also goes into DATABASE_URL)
$ openssl rand -hex 32      # -> SECRET_KEY
```

Edit them (`nano`):

| File | Set |
|---|---|
| `deploy/.env` | `SITE_ADDRESS=app.example.com` |
| `deploy/db/db.env` | `POSTGRES_PASSWORD=<the 24-byte hex>` (leave user and database as `gestoria`) |
| `deploy/api.env` | `DATABASE_URL=postgresql+psycopg://gestoria:<same password>@db:5432/gestoria` (no `sslmode`), `SECRET_KEY=<the 32-byte hex>`, `GOOGLE_CLIENT_ID=<from Part 1>`, `GOOGLE_ALLOWED_EMAILS='["you@gmail.com"]'` |

Start the database first and wait for `healthy`:

```sh
$ docker compose -f deploy/db/compose.yaml up -d
$ docker compose -f deploy/db/compose.yaml ps          # db: healthy; backup: running
$ docker compose -f deploy/db/compose.yaml logs backup # "backup ok: ..." after a few seconds
```

Build, migrate and start the app. **Always pass both `-f` files** for app commands (the second
attaches `api` to the database network); define them once per shell session:

```sh
$ export RELEASE=$(git rev-parse --short HEAD)
$ F="-f deploy/compose.yaml -f deploy/db/api-network.yaml"
$ docker compose $F build                              # several minutes: npm ci + Angular build
$ docker compose $F run --rm api alembic upgrade head
$ docker compose $F run --rm api alembic current
$ docker compose $F run --rm api alembic heads         # must print the same revision as `current`
$ docker compose $F up -d
$ docker compose $F logs -f web                        # watch Caddy get the certificate; Ctrl-C to leave
```

If the migration cannot connect, check that `DATABASE_URL` uses host `db` and the same
password as `db.env`, and that the db container is healthy. If Caddy cannot get a
certificate, DNS (Part 3) or the Hetzner firewall (Part 2) is the usual cause.

## Part 6 — Verify, then protect the data

With **synthetic data only**:

1. `curl https://app.example.com/api/v1/auth/config` *(laptop)* returns your client ID.
2. Open `https://app.example.com`, refresh on `/gastos` (no 404), sign in with Google.
3. Sign in with a Google account **not** on the allowlist: it must be refused.
4. Create an entity and one test entry. Then `docker compose $F up -d --force-recreate api`
   and confirm the entry is still there.

**Backup drill (launch gate 3).** The `backup` container writes daily dumps to
`/var/backups/gestoria`. Prove one restores:

```sh
$ ls -l /var/backups/gestoria
$ docker run -d --name pgtest -e POSTGRES_PASSWORD=test postgres:16-alpine && sleep 6
$ docker exec pgtest createdb -U postgres restoretest
$ docker exec -i pgtest pg_restore -U postgres -d restoretest --no-owner --no-acl --exit-on-error < /var/backups/gestoria/<newest>.dump
$ docker exec pgtest psql -U postgres -d restoretest -c "select version_num from alembic_version"
$ docker rm -f pgtest
```

Then copy a dump **off the server**, encrypted, for example from your laptop
`scp deploy@<server-ip>:/var/backups/gestoria/<file>.dump .` and store it encrypted. Same-host
dumps do not survive losing the server. Check `docker compose -f deploy/db/compose.yaml logs
backup` now and then: a failed backup only logs `BACKUP FAILED`.

Only now: take a fresh dump, then import real data (a dump of the dev database, or the
ContaSimple workbook with its dry run first; the libro import has **no batch undo**). See
"If the data already lives in your local development DB" in the main guide.

## Day to day

- **New release:** follow "Every subsequent release" in the main guide. Keep `$F` (both files)
  on every `build`, `run`, `up`.
- **Change the allowlist:** edit `deploy/api.env`, then `docker compose $F up -d --force-recreate api`.
- **Never** run `docker compose down -v`, `docker volume prune` or `docker system prune --volumes`
  on this server: the data is in the volume `gestoria-pgdata`.
- **Logs:** `docker compose $F logs -f api`; database: `docker compose -f deploy/db/compose.yaml logs -f db`.
