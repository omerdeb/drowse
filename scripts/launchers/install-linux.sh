#!/usr/bin/env bash
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

set -euo pipefail

usage() {
  echo "Usage: $0 [PATH | --uninstall | -h | --help]"
  echo "  --uninstall  Remove the launcher and keep the Drowse profile."
}

if (( $# > 1 )); then
  usage >&2
  exit 2
fi
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  --uninstall) : "${HOME:?HOME must be set for uninstall}" ;;
  -*) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
esac

LOCAL_BIN="$HOME/.local/bin"
APPS_DIR="$HOME/.local/share/applications"
if [[ "${1:-}" == --uninstall ]]; then
  rm -f "$LOCAL_BIN/drowse" "$APPS_DIR/drowse.desktop"
  for size in 16 32 48 64 128; do
    rm -f "$HOME/.local/share/icons/hicolor/${size}x${size}/apps/drowse.png"
  done
  update-desktop-database "$APPS_DIR" 2>/dev/null || true
  exit 0
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

BIN="${1:-}"
if [[ -z "$BIN" ]]; then
  for candidate in \
    "$REPO_ROOT/engine/obj-x86_64-pc-linux-gnu/dist/bin/zen" \
    "$(dirname "$SCRIPT_DIR")/zen" \
    "$SCRIPT_DIR/zen"; do
    if [[ -x "$candidate" ]]; then
      BIN="$candidate"
      break
    fi
  done
fi

if [[ -z "$BIN" || ! -x "$BIN" ]]; then
  usage >&2
  exit 1
fi

BIN="$(readlink -f "$BIN")"
BIN_DIR="$(dirname "$BIN")"
ICON_DIR="$HOME/.local/share/icons/hicolor/scalable/apps"
mkdir -p "$LOCAL_BIN" "$APPS_DIR" "$ICON_DIR"

cat > "$LOCAL_BIN/drowse" <<EOF
#!/usr/bin/env bash
set -euo pipefail

BIN="$BIN"
DATA_HOME="\${XDG_DATA_HOME:-\$HOME/.local/share}"
PROFILE_DIR="\$DATA_HOME/drowse/profile"
# Drowse was called Zen Browser Lite before: keep using that profile if it is there.
if [[ ! -d "\$PROFILE_DIR" && -d "\$DATA_HOME/zen-lite/profile" ]]; then
  PROFILE_DIR="\$DATA_HOME/zen-lite/profile"
fi

has_profile_arg=0
for arg in "\$@"; do
  case "\$arg" in
    -P|-p|--profile|-profile|--ProfileManager|-ProfileManager|--profile=*|-P=*|-p=*)
      has_profile_arg=1
      break
      ;;
  esac
done

export MOZ_APP_REMOTINGNAME=drowse

if [[ "\$has_profile_arg" -eq 0 ]]; then
  mkdir -p "\$PROFILE_DIR"
  exec "\$BIN" --class drowse --name drowse --profile "\$PROFILE_DIR" "\$@"
else
  exec "\$BIN" --class drowse --name drowse "\$@"
fi
EOF
chmod +x "$LOCAL_BIN/drowse"

ICON_VALUE="drowse"
OFFICIAL_ICON="$BIN_DIR/browser/chrome/icons/default/default128.png"
if [[ -f "$OFFICIAL_ICON" ]]; then
  ICON_VALUE="$OFFICIAL_ICON"
fi
for size in 16 32 48 64 128; do
  SRC_ICON="$BIN_DIR/browser/chrome/icons/default/default${size}.png"
  if [[ -f "$SRC_ICON" ]]; then
    ICON_PNG_DIR="$HOME/.local/share/icons/hicolor/${size}x${size}/apps"
    mkdir -p "$ICON_PNG_DIR"
    cp "$SRC_ICON" "$ICON_PNG_DIR/drowse.png"
  fi
done

cat > "$APPS_DIR/drowse.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Drowse
GenericName=Web Browser
Comment=Low-memory web browser based on Zen Browser (unofficial)
Exec=$LOCAL_BIN/drowse %u
Icon=$ICON_VALUE
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;text/xml;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
StartupWMClass=drowse
StartupNotify=true
EOF

update-desktop-database "$APPS_DIR" 2>/dev/null || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -f -t "$HOME/.local/share/icons/hicolor" 2>/dev/null || true
command -v kbuildsycoca6 >/dev/null 2>&1 && kbuildsycoca6 || true
command -v kbuildsycoca5 >/dev/null 2>&1 && kbuildsycoca5 || true

if [[ -f "$BIN_DIR/application.ini" ]] && grep -q "updates.zen-browser.app" "$BIN_DIR/application.ini"; then
  # Legacy Lite builds that still point at upstream Zen must keep updates locked
  # until the user upgrades to a self-signed zen-updates build.
  if [[ -w "$BIN_DIR" && ! -e "$BIN_DIR/distribution/policies.json" ]]; then
    mkdir -p "$BIN_DIR/distribution"
    cat > "$BIN_DIR/distribution/policies.json" <<'EOF'
{
  "policies": {
    "DisableAppUpdate": true,
    "AppAutoUpdate": false,
    "BackgroundAppUpdate": false
  }
}
EOF
  fi
fi

echo "Installed $LOCAL_BIN/drowse and $APPS_DIR/drowse.desktop"
