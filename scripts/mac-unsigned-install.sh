#!/usr/bin/env bash
# Rozchodí nepodepsaný HR Přepisovač na macOS (bez Apple Developer účtu).
#
# Dělá dvě věci — obě jsou potřeba:
#   1) xattr -cr     → odstraní karanténu (příznak „stáhnuto z internetu“)
#   2) codesign -s - → ad-hoc podpis; bez něj má bundle po přebalení NEPLATNÝ
#                      podpis a macOS hlásí „aplikace je poškozena“. Na Apple
#                      Silicon samotné xattr NESTAČÍ.
#
# Podpis se dělá S ENTITLEMENTS a zvnějšku dovnitř (ne `--deep`). Bez
# `com.apple.security.cs.allow-jit` nedostane V8 od jádra JIT paměť, aplikace
# se spustí a do půl sekundy spadne (SIGTRAP v ElectronMain).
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

WORKDIR="$(mktemp -d -t hr-transcribe)"
trap 'rm -rf "$WORKDIR"' EXIT
ENTITLEMENTS="$WORKDIR/entitlements.plist"
cat >"$ENTITLEMENTS" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>com.apple.security.cs.allow-jit</key>
    <true/>
    <key>com.apple.security.cs.allow-unsigned-executable-memory</key>
    <true/>
    <key>com.apple.security.cs.allow-dyld-environment-variables</key>
    <true/>
    <key>com.apple.security.cs.disable-library-validation</key>
    <true/>
  </dict>
</plist>
PLIST

echo "2/3 Podepisuji ad-hoc (lokálně, bez certifikátu)…"
# Nejdřív vnořený kód od nejhlubšího, teprve pak celý bundle. `--deep` se
# nepoužívá schválně: zahodí entitlements a Apple ho nedoporučuje.
sign() {
  codesign --force --sign - --timestamp=none --options runtime \
    --entitlements "$ENTITLEMENTS" "$1"
}

{
  # Vnořené bundly (helper .app, frameworky).
  find "$APP/Contents" \( -name '*.app' -o -name '*.framework' \) -type d -print
  # Samostatné binárky (dylib, .node, crashpad handler). Datové soubory
  # (.pak, snapshoty, ikony) by codesign odmítl, proto filtr na Mach-O.
  find "$APP/Contents" -type f -print0 | xargs -0 file -- |
    { grep 'Mach-O' || true; } | sed 's/:[^:]*Mach-O.*$//'
} | awk -F/ '{ print NF"\t"$0 }' | sort -rn | cut -f2- >"$WORKDIR/code-paths"

while IFS= read -r item; do
  [[ -n "$item" ]] || continue
  sign "$item"
done <"$WORKDIR/code-paths"
sign "$APP"

echo "3/3 Ověřuji podpis…"
if codesign --verify --deep --strict --verbose=2 "$APP" &&
  codesign --display --entitlements :- "$APP" 2>&1 |
    grep -q "com.apple.security.cs.allow-jit"; then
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
