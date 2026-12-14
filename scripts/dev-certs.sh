#!/bin/sh
# Genera el certificado HTTPS local para https://sto.localhost:5443 con mkcert.
# Los certificados quedan en infra/local/certs/, que está excluido del repositorio.
set -eu

DIR="infra/local/certs"

if ! command -v mkcert >/dev/null 2>&1; then
  echo "mkcert no está instalado. Vea el README, sección «Instalar las herramientas»." >&2
  exit 1
fi

mkdir -p "$DIR"
mkcert -install
mkcert -cert-file "$DIR/sto.localhost.pem" -key-file "$DIR/sto.localhost-key.pem" \
  sto.localhost localhost 127.0.0.1 ::1
chmod 600 "$DIR/sto.localhost-key.pem"
echo "Certificado listo en $DIR. Abra https://sto.localhost:5443 después de 'pnpm dev'."
