#!/bin/bash
# Démarre Lutrin sur cette machine et ouvre le navigateur.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
if [[ -d "$HERE/../Resources/lutrin" ]]; then
  APP="$(cd "$HERE/../Resources/lutrin" && pwd)"
else
  APP="$HERE"
fi

if [[ -d /Users/pauldodiouf/Padojadi-apps ]]; then
  DEST="/Users/pauldodiouf/Padojadi-apps/lutrin"
else
  DEST="${HOME}/Padojadi-apps/lutrin"
fi

mkdir -p "$APP/data"
if ! touch "$APP/data/.ecriture" 2>/dev/null; then
  mkdir -p "$DEST"
  if command -v rsync >/dev/null 2>&1; then
    rsync -a --exclude data "$APP/" "$DEST/"
    mkdir -p "$DEST/data"
    if [[ ! -f "$DEST/data/accounts.json" && -d "$APP/data" ]]; then
      rsync -a "$APP/data/" "$DEST/data/"
    fi
  else
    mkdir -p "$DEST"
    cp -R "$APP/." "$DEST/"
  fi
  APP="$DEST"
else
  rm -f "$APP/data/.ecriture"
fi

NODE=""
OS="$(uname -s)"
ARCH="$(uname -m)"
if [[ "$OS" == "Darwin" ]]; then
  case "$ARCH" in
    arm64) NODE_NAME="darwin-arm64" ;;
    *) NODE_NAME="darwin-x64" ;;
  esac
  NODE_HOME="$APP/node/$NODE_NAME"
  if [[ ! -x "$NODE_HOME/bin/node" && -f "$APP/node/node-${NODE_NAME}.tar.gz" ]]; then
    mkdir -p "$NODE_HOME"
    tar -xzf "$APP/node/node-${NODE_NAME}.tar.gz" -C "$NODE_HOME" --strip-components=1
  fi
  if [[ -x "$NODE_HOME/bin/node" ]]; then
    NODE="$NODE_HOME/bin/node"
  fi
fi
if [[ -z "$NODE" ]]; then
  NODE="$(command -v node || true)"
fi
if [[ -z "$NODE" ]]; then
  echo "Node.js est introuvable. Sur Mac, le dossier node/ de Lutrin devrait le contenir."
  exit 1
fi

PORT="${LUTRIN_PORT:-8791}"
export LUTRIN_DATA="$APP/data"
export LUTRIN_STATIC="$APP/frontend"
export LUTRIN_HOST="${LUTRIN_HOST:-127.0.0.1}"
export LUTRIN_PORT="$PORT"
unset LUTRIN_ADMIN_PASSWORD

mkdir -p "$APP/logs"
PIDFILE="$APP/logs/lutrin.pid"
if [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
  true
else
  nohup "$NODE" "$APP/backend/server.js" >>"$APP/logs/lutrin.log" 2>&1 &
  echo $! >"$PIDFILE"
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    if curl -sf -o /dev/null "http://127.0.0.1:${PORT}/connexion"; then
      break
    fi
    sleep 0.25
  done
fi

URL="http://127.0.0.1:${PORT}/connexion"
if [[ "$OS" == "Darwin" ]]; then
  open "$URL"
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 || true
fi
echo "Lutrin : ${URL}"
