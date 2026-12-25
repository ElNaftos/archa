#!/bin/bash
# Spustí Archu na Macu a Linuxu. Poprvé stáhne Python a data, pak už internet nepotřebuje.
cd "$(dirname "$0")" || exit 1
konec(){ echo "$1"; [ -t 0 ] && read -r -p "Enter zavře okno."; exit 1; }
V=3.14.11; D=20261215
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) T=aarch64-apple-darwin; S=31560ea435133f1f81691492e56a84471e618ce242a835eb87e24c79c57c993c;;
  Darwin-x86_64) T=x86_64-apple-darwin; S=9e108fdb39f20ebcd1e618c3ece8d34e9b98731429e5f81729c867e94604b191;;
  Linux-x86_64) T=x86_64-unknown-linux-gnu; S=af8720bd1e0d71d84f3da6cbf0d8ac93fc1bc381e868f173c880a3f134bd0b19;;
  Linux-aarch64) T=aarch64-unknown-linux-gnu; S=0d5e1d3b73331d78d11d2d8653f20fb6efb1ac2fac62845cd7fdd87dc2da2758;;
  *) konec "Tenhle typ počítače Archa zatím neumí.";;
esac
PY=.python/python/bin/python3
if ! "$PY" -c "import ssl, sqlite3" 2>/dev/null; then
  echo "Připravuji Archu (jen poprvé, asi 30 MB)…"; rm -rf .python; mkdir -p .python/nove; A=.python/python.tar.gz
  curl -fL --progress-bar -o "$A" "https://github.com/astral-sh/python-build-standalone/releases/download/$D/cpython-$V%2B$D-$T-install_only_stripped.tar.gz" || konec "Nejde stáhnout Python. Zkontrolujte internet a zkuste to znovu."
  M=$( (shasum -a 256 "$A" 2>/dev/null || sha256sum "$A") | cut -d' ' -f1)
  [ "$M" = "$S" ] || { rm -f "$A"; konec "Stažený soubor je poškozený. Spusťte Archu znovu."; }
  # Teprve celý rozbalený Python se dá na místo. Přerušené rozbalení tak Archu nerozbije.
  tar -xzf "$A" -C .python/nove && mv .python/nove/python .python/python && rm -rf "$A" .python/nove || konec "Nejde rozbalit Python. Možná je plný disk."
fi
VOLBA=""; SDILENI=""; for a in "$@"; do [ "$a" = data ] && VOLBA="--volba"; [ "$a" = telefony ] && SDILENI="--lan"; done
[ -n "$ARCHA_SADA" ] && VOLBA="$ARCHA_SADA"
SPI=""; command -v caffeinate >/dev/null && SPI="caffeinate -i"
trap : INT          # Ctrl+C zastaví jen stahování, Archa se otevře s tím, co má
$SPI "$PY" -X utf8 -B nastroje/instalace.py $VOLBA; R=$?
trap - INT
[ -n "$ARCHA_JEN_PRIPRAV" ] && exit $R
[ $R = 0 ] || echo "Data nejsou úplná. Archa se otevře s tím, co už má. Stahování naváže, až ji příště spustíte."
if [ -z "$SDILENI" ] && curl -s -m 2 http://127.0.0.1:8765/api/stav | grep -q '"archa":2'; then "$PY" -m webbrowser http://127.0.0.1:8765/ >/dev/null; exit 0; fi
$SPI "$PY" -X utf8 -B obsah/portal/portal.py --otevri $SDILENI || konec "Archa skončila."
