# Musiqueai

Application Lutrin : un lutrin numérique pour lire et préparer des partitions.

Le dépôt regroupe les deux parties :

- `frontend/` — interface
- `backend/` — API

## VPS

Le serveur est [vps117275.serveur-vps.net](https://vps117275.serveur-vps.net/) (`195.110.35.45`). Ce nom sert Compta 2TIC. Lutrin est publié sur [lutrin-padojadi.2ticglobal.com](https://lutrin-padojadi.2ticglobal.com/) : le bouton **Écrire une partition** ouvre l’éditeur.

| Rôle | Chemin sur le VPS |
| --- | --- |
| Frontend | `/opt/lutrin/frontend` |
| Backend | `/opt/lutrin/backend` |
| Éditeur public | `/var/www/lutrin/ecrire/` |
| Sauvegardes | `/var/backups/lutrin/` |

La copie et la sauvegarde se font avec la clé privée SSH (le fichier `.pub` ne suffit pas) :

```bash
SSH_KEY=~/.ssh/id_ed25519 ./deploy/backup-vps.sh
```

Chaque exécution met à jour les deux dossiers, puis écrit une archive `.tar.gz` et un bundle Git datés pour chacun.
