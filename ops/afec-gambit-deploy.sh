#!/bin/bash
# /usr/local/bin/afec-gambit-deploy.sh on the VPS (reference copy). Pull-based auto deploy, run every minute by afec-gambit-deploy.timer. Log: /var/log/afec-gambit-deploy.log
export PATH=/usr/local/bin:/usr/bin:/bin:$PATH PM2_HOME=/root/.pm2
exec 9>/var/lock/afec-gambit-deploy.lock; flock -n 9 || exit 0
LOG=/var/log/afec-gambit-deploy.log; cd /opt/afec-gambit/src || exit 1
git fetch -q origin main 2>>$LOG || { echo "$(date '+%F %T') fetch failed" >>$LOG; exit 0; }
cur=$(git rev-parse HEAD); new=$(git rev-parse origin/main); [ "$cur" = "$new" ] && [ -z "$FORCE" ] && exit 0
changed=$(git diff --name-only $cur $new)
git reset -q --hard origin/main || { echo "$(date '+%F %T') reset failed" >>$LOG; exit 1; }
echo "$(date '+%F %T') deployed ${cur:0:7} -> ${new:0:7}" >>$LOG
if echo "$changed" | grep -qE '^(server/engine|chess\.js|ecosystem\.config\.js)'; then
  pm2 reload afec-gambit-engine --update-env >>$LOG 2>&1; sleep 3
  curl -sf http://127.0.0.1:3040/engine/health >/dev/null && echo "$(date '+%F %T') engine reloaded, healthy" >>$LOG || echo "$(date '+%F %T') ENGINE UNHEALTHY after reload" >>$LOG
fi
# multiplayer service (ws): install deps when the lockfile changed, then start/reload it
if echo "$changed" | grep -qE '^(server/mp-server|package(-lock)?\.json|chess\.js|ecosystem\.config\.js)' || [ ! -d node_modules/ws ]; then
  if [ ! -d node_modules/ws ] || echo "$changed" | grep -qE '^package(-lock)?\.json'; then npm ci --omit=dev --no-audit --no-fund >>$LOG 2>&1; fi
  mkdir -p /opt/afec-gambit/mp-data
  pm2 startOrReload ecosystem.config.js --only afec-gambit-mp --update-env >>$LOG 2>&1; pm2 save >/dev/null 2>&1; sleep 3
  curl -sf http://127.0.0.1:3043/mp/health >/dev/null && echo "$(date '+%F %T') multiplayer reloaded, healthy" >>$LOG || echo "$(date '+%F %T') MULTIPLAYER UNHEALTHY after reload" >>$LOG
fi

# Telegram menu button: point it at the deployed commit (?v=<short>) so Telegram's WebView does not reuse an old cached page.
if [ -f /opt/afec-gambit/bot.env ]; then
  ( set -a; . /opt/afec-gambit/bot.env; set +a
    v=$(git rev-parse --short=7 HEAD)
    if [ -n "$TG_BOT_TOKEN" ]; then
      ok=$(curl -s -m 15 "https://api.telegram.org/bot${TG_BOT_TOKEN}/setChatMenuButton" -H 'content-type: application/json' \
        -d "{\"menu_button\":{\"type\":\"web_app\",\"text\":\"Play\",\"web_app\":{\"url\":\"https://gambit.playtraderscity.com/?v=${v}\"}}}" | grep -c '"ok":true')
      echo "$(date '+%F %T') menu button -> ?v=${v} ok=${ok}" >>$LOG
      pm2 reload afec-gambit-bot --update-env >/dev/null 2>&1
    fi ) 2>>$LOG
fi
