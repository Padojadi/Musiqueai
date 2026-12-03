#!/bin/bash
# Copie frontend/ et backend/ de Lutrin sur le VPS, puis en fait
# une sauvegarde datée (archive et bundle Git) sans toucher à Compta 2TIC.
#
# La clé doit être la clé PRIVÉE SSH (pas le fichier .pub).
# Exemple : SSH_KEY=~/.ssh/id_ed25519 ./deploy/backup-vps.sh
set -euo pipefail

TARGET="${1:-root@195.110.35.45}"
KEY="${SSH_KEY:-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ -z "$KEY" || ! -f "$KEY" ]]; then
  echo "Indiquez la clé privée : SSH_KEY=/chemin/id_ed25519 $0 ${TARGET}" >&2
  echo "Le fichier .pub ne permet pas d'ouvrir la session." >&2
  exit 1
fi

ssh_opts=(-i "$KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new)

ssh "${ssh_opts[@]}" "$TARGET" "install -d -m 755 /opt/lutrin/frontend /opt/lutrin/backend /var/backups/lutrin"

rsync -az --chown=root:root \
  --exclude .git --exclude .venv --exclude node_modules --exclude __pycache__ \
  -e "ssh ${ssh_opts[*]}" \
  "$ROOT/frontend/" "${TARGET}:/opt/lutrin/frontend/"

rsync -az --chown=root:root \
  --exclude .git --exclude .venv --exclude node_modules --exclude __pycache__ \
  -e "ssh ${ssh_opts[*]}" \
  "$ROOT/backend/" "${TARGET}:/opt/lutrin/backend/"

ssh "${ssh_opts[@]}" "$TARGET" "bash -s" <<'EOF'
set -euo pipefail
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 755 /var/backups/lutrin

save_repo() {
  name="$1"
  dir="/opt/lutrin/${name}"
  cd "$dir"
  if [[ ! -d .git ]]; then
    git init
    git symbolic-ref HEAD refs/heads/main
  fi
  git add -A
  if ! git diff --cached --quiet; then
    git -c user.name="Lutrin backup" -c user.email="lutrin@localhost" \
      commit -m "Sauvegarde ${name} ${stamp}"
  fi
  tar -C /opt/lutrin -czf "/var/backups/lutrin/${name}-${stamp}.tar.gz" "$name"
  git bundle create "/var/backups/lutrin/${name}-${stamp}.bundle" --all
  echo "Sauvegarde ${name} : /var/backups/lutrin/${name}-${stamp}.tar.gz"
}

save_repo frontend
save_repo backend
ls -l /var/backups/lutrin
EOF
