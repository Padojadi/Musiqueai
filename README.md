# Musiqueai

Application Lutrin : un lutrin numérique pour lire et préparer des partitions.

Le dépôt regroupe les deux parties :

- `frontend/` — interface
- `backend/` — API

## VPS

Le serveur est [vps117275.serveur-vps.net](https://vps117275.serveur-vps.net/) (`195.110.35.45`). Le site public sert déjà Compta 2TIC. Lutrin n’y est pas publié : les dossiers et leurs sauvegardes restent à part.

| Rôle | Chemin sur le VPS |
| --- | --- |
| Frontend | `/opt/lutrin/frontend` |
| Backend | `/opt/lutrin/backend` |
| Sauvegardes | `/var/backups/lutrin/` |

La copie et la sauvegarde se font avec la clé privée SSH (le fichier `.pub` ne suffit pas) :

```bash
SSH_KEY=~/.ssh/id_ed25519 ./deploy/backup-vps.sh
```

Chaque exécution met à jour les deux dossiers, puis écrit une archive `.tar.gz` et un bundle Git datés pour chacun.
