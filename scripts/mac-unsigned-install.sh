#!/usr/bin/env bash
# Rozchodí nepodepsaný HR Přepisovač na macOS (bez Apple Developer účtu).
#
# Dělá dvě věci — obě jsou potřeba:
#   1) xattr -cr     → odstraní karanténu (příznak „stáhnuto z internetu“)
#   2) codesign -s - → ad-hoc podpis; bez něj má bundle po přebalení NEPLATNÝ
#                      podpis a macOS hlásí „aplikace je poškozena“. Na Apple
#                      Silicon samotné xattr NESTAČÍ.
set -euo pipefail

APP="${1:-/Applications/HR Přepisovač.app}"

if [[ "$APP" == /Volumes/* ]]; then
  echo "Zadaná cesta míří na připojený DMG ($APP) — to je svazek jen pro čtení."
  echo "Nejdřív aplikaci přetáhněte do složky Aplikace, pak spusťte:"
  echo "  $0 \"/Applications/HR Přepisovač.app\""
  exit 1
fi

if [[ ! -d "$APP" ]]; then
  echo "Aplikace nenalezena: $APP"
  echo ""
  echo "1) Otevřete DMG ze release, přetáhněte HR Přepisovač do Aplikace."
  echo "2) Spusťte znovu: $0 \"/Applications/HR Přepisovač.app\""
  exit 1
fi

if ! command -v codesign >/dev/null 2>&1; then
  echo "Chybí nástroj codesign (Xcode Command Line Tools)."
  echo "Nainstalujte je příkazem:  xcode-select --install"
  echo "Po instalaci spusťte tento skript znovu."
  exit 1
fi

echo "1/3 Odstraňuji karanténu…"
xattr -cr "$APP"

echo "2/3 Podepisuji ad-hoc (lokálně, bez certifikátu)…"
if ! codesign --force --deep --sign - "$APP"; then
  echo "Podpis celého bundle selhal, zkouším vnořené části…"
  while IFS= read -r -d '' item; do
    codesign --force --sign - "$item"
  done < <(
    find "$APP/Contents/Frameworks" -maxdepth 1 -mindepth 1 \
      \( -name '*.app' -o -name '*.framework' -o -name '*.dylib' -o -name '*.node' \) \
      -print0 2>/dev/null
  )
  codesign --force --sign - "$APP"
fi

echo "3/3 Ověřuji podpis…"
if codesign --verify --strict --verbose=2 "$APP"; then
  echo ""
  echo "Hotovo. Spusťte: Finder → Aplikace → HR Přepisovač (dvojklik)."
  echo "Pokud se objeví „Apple nemůže zkontrolovat, zda aplikace neobsahuje"
  echo "škodlivý software“, jděte do Nastavení systému → Soukromí a zabezpečení"
  echo "a klikněte na Přesto otevřít (tlačítko se objeví až po prvním pokusu o spuštění)."
else
  echo ""
  echo "Ověření podpisu neprošlo. Zkuste aplikaci smazat, znovu přetáhnout z DMG"
  echo "a skript spustit ještě jednou. Pokud to nepomůže, kontaktujte IT."
  exit 1
fi
