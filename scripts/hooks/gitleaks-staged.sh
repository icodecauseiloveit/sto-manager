#!/bin/sh
# Bloquea el commit si gitleaks encuentra un secreto en los cambios preparados.
# Si gitleaks no está instalado, el commit también se bloquea: falla cerrado (§2, R7).
set -eu

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "gitleaks no está instalado: el commit se bloquea para no subir secretos por accidente." >&2
  echo "Instálelo (README, sección «Instalar las herramientas») y vuelva a intentarlo." >&2
  exit 1
fi

exec gitleaks git --pre-commit --staged --redact --no-banner --verbose --config .gitleaks.toml
