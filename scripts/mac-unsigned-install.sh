#!/usr/bin/env bash
# Odstraní karanténu macOS u staženého nepodepsaného HR Přepisovače (bez Apple Developer účtu).
set -euo pipefail

APP="${1:-/Applications/HR Přepisovač.app}"

if [[ ! -d "$APP" ]]; then
  echo "Aplikace nenalezena: $APP"
  echo ""
  echo "1) Otevřete DMG ze release, přetáhněte HR Přepisovač do Aplikace."
  echo "2) Spusťte znovu: $0 \"/Applications/HR Přepisovač.app\""
  exit 1
fi

xattr -cr "$APP"
echo "Karanténa odstraněna."
echo "Poprvé spusťte: Finder → Aplikace → HR Přepisovač → pravé tlačítko → Otevřít → Otevřít."
