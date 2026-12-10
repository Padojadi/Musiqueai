#!/bin/bash
# Installe le service des comptes et ferme l'éditeur derrière la connexion.
# N'écrit le mot de passe admin que si le magasin n'existe pas encore.
set -euo pipefail

if [[ ! -f /etc/lutrin/auth.env ]]; then
  install -d -m 755 /etc/lutrin
  password="$(node -e "console.log(require('crypto').randomBytes(9).toString('base64url'))")"
  printf 'LUTRIN_ADMIN_PASSWORD=%s\n' "$password" > /etc/lutrin/auth.env
  chmod 600 /etc/lutrin/auth.env
fi

install -d -m 750 -o www-data -g www-data /var/lib/lutrin
install -m 644 /opt/lutrin/backend/lutrin-auth.service /etc/systemd/system/lutrin-auth.service
systemctl daemon-reload
systemctl enable lutrin-auth
systemctl restart lutrin-auth

python3 - << 'PY'
from pathlib import Path
path = Path("/etc/nginx/sites-enabled/lutrin-padojadi")
text = path.read_text()
if "location /api/" not in text:
    block = """
    location /api/ {
        proxy_pass http://127.0.0.1:8791;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location = /auth/check {
        internal;
        proxy_pass http://127.0.0.1:8791/auth/check;
        proxy_pass_request_body off;
        proxy_set_header Content-Length "";
        proxy_set_header Cookie $http_cookie;
    }

    location /ecrire/ {
        auth_request /auth/check;
        error_page 401 = @login;
        try_files $uri $uri/ =404;
    }

    location = /connexion {
        try_files /connexion.html =404;
    }

    location @login {
        return 302 /connexion;
    }

"""
    text = text.replace("    location /assets/ {", block + "    location /assets/ {", 1)
    text = text.replace(
        "    location /assets/ {\n        try_files $uri =404;\n",
        "    location /assets/ {\n        auth_request /auth/check;\n        error_page 401 = @login;\n        try_files $uri =404;\n",
        1,
    )
    path.write_text(text)
text = path.read_text()
# Une bibliothèque de chants dépasse 1 Mo. La limite nginx doit rester
# au-dessus de celle du serveur Node (8 Mo).
def raise_scores_body(source):
    start = source.find("location /api/ {")
    if start < 0:
        return source
    end = source.find("\n    }", start)
    if end < 0:
        return source
    block = source[start:end]
    if "client_max_body_size" in block:
        block = block.replace(
            next(line for line in block.splitlines() if "client_max_body_size" in line),
            "        client_max_body_size 8m;",
            1,
        )
    else:
        block = block.replace(
            "location /api/ {",
            "location /api/ {\n        client_max_body_size 8m;",
            1,
        )
    return source[:start] + block + source[end:]

text = raise_scores_body(text)
text = text.replace("return 302 /;", "return 302 /connexion;")
if "location = /connexion" not in text:
    text = text.replace(
        "    location / {\n",
        "    location = /connexion {\n        try_files /connexion.html =404;\n    }\n\n    location / {\n        auth_request /auth/check;\n        error_page 401 = @login;\n",
        1,
    )
path.write_text(text)
print("nginx lutrin à jour")
PY
nginx -t
systemctl reload nginx
