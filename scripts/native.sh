#!/usr/bin/env bash
# Install Nexus into the regular LearnHarness profile, or remove it again.
# Usage: scripts/native.sh install <Learning Paths checkout> | uninstall
# The records database is never deleted.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
lh=${LH_DATA_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/LearnHarness/data}
home=${NEXUS_HOME:-${XDG_DATA_HOME:-$HOME/.local/share}/nexus-learning}/native
unit=${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/nexus-learning.service
plugin=$lh/plugins/learning-path
state=$lh/plugins-state.json
port=${NEXUS_PORT:-47832}

[[ -d $lh/plugins ]] || { echo "No LearnHarness profile at $lh" >&2; exit 1; }
if [[ -e $plugin/dist && ! -f $plugin/dist/.nexus-build ]]; then
  echo "$plugin holds a Learning Paths install that Nexus did not make. Remove it in LearnHarness first." >&2
  exit 1
fi

# Turn learning-path on or off in plugins-state.json, leaving every other entry alone.
enable() {
  [[ -e $state.nexus-backup || ! -e $state ]] || cp -p "$state" "$state.nexus-backup"
  node -e '
    const fs = require("node:fs"), [file, on] = process.argv.slice(1)
    const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8"))
      : { version: 1, enabled: {}, communityEnabled: true }
    if (on === "1") { state.enabled["learning-path"] = true; state.communityEnabled = true }
    else delete state.enabled["learning-path"]
    fs.writeFileSync(file + ".tmp", JSON.stringify(state), { mode: 0o644 })
    fs.renameSync(file + ".tmp", file)
  ' "$state" "$1"
}

if [[ ${1:-} == uninstall ]]; then
  systemctl --user disable --now nexus-learning.service 2>/dev/null || true
  rm -f "$unit"
  systemctl --user daemon-reload
  [[ ! -e $plugin/dist ]] || rm -rf "$plugin/dist"
  rm -f "$plugin/data/nexus.json"
  [[ ! -e $state ]] || enable 0
  echo "Nexus removed from LearnHarness. Your records are kept in $home."
  exit 0
fi
[[ ${1:-} == install && -n ${2:-} ]] || { echo 'Usage: scripts/native.sh install <Learning Paths checkout> | uninstall' >&2; exit 2; }
paths=$2

# Snapshot the server, so switching branches in this repository never changes the running service.
mkdir -p "$home"
rm -rf "$home/app.new"
mkdir -p "$home/app.new/node_modules"
cp -r src package.json "$home/app.new/"
cp -r node_modules/ts-fsrs "$home/app.new/node_modules/"
rm -rf "$home/app.old"
[[ ! -e $home/app ]] || mv "$home/app" "$home/app.old"
mv "$home/app.new" "$home/app"
rm -rf "$home/app.old"

if [[ ! -f $home/env ]]; then
  printf 'NEXUS_TOKEN=%s\nNEXUS_DB=%s\nNEXUS_PORT=%s\n' "$(openssl rand -hex 32)" "$home/records.sqlite" "$port" >"$home/env"
fi
token=$(sed -n 's/^NEXUS_TOKEN=//p' "$home/env")
port=$(sed -n 's/^NEXUS_PORT=//p' "$home/env")

mkdir -p "$(dirname "$unit")"
cat >"$unit" <<EOF
[Unit]
Description=Nexus learning server for LearnHarness

[Service]
EnvironmentFile=$home/env
ExecStart="$(command -v node)" "$home/app/src/server/server.mjs"
Restart=on-failure

[Install]
WantedBy=default.target
EOF
systemctl --user daemon-reload
systemctl --user enable nexus-learning.service
systemctl --user restart nexus-learning.service
for i in {1..50}; do
  curl --silent --fail --max-time 2 -H "Authorization: Bearer $token" "http://127.0.0.1:$port/today" >/dev/null && break
  [[ $i != 50 ]] || { journalctl --user -u nexus-learning.service -n 20 --no-pager >&2; exit 1; }
  sleep .2
done

mkdir -p "$plugin/data"
stage=$(mktemp -d "$plugin/.build-XXXXXXXX")
trap 'rm -rf "$stage"' EXIT
node scripts/build-plugin.mjs "$paths" "$stage/dist"
touch "$stage/dist/.nexus-build"
chmod -R u=rwX,go=rX "$stage/dist"
[[ ! -e $plugin/dist ]] || mv "$plugin/dist" "$stage/previous"
mv "$stage/dist" "$plugin/dist"
printf '{"port":%s,"token":"%s"}\n' "$port" "$token" >"$plugin/data/nexus.json"
enable 1

echo "Nexus installed into $lh."
echo "Server: nexus-learning.service on port $port. Records: $home/records.sqlite"
if pgrep -f LearnHarness >/dev/null; then echo 'Restart LearnHarness to load Learning Paths and Nexus Today.'; fi
