#!/bin/sh
# Uploads the folder release/ to a server and starts the new version there. It deletes nothing on the server,
# so one can go back to every older version.
#   npm run release
#   deploy/upload.sh user@host
# PORT=8080  port of the game server, if it is another one
# FORCE=1    restart although matches are running, which ends them
set -eu

target=${1:?"usage: deploy/upload.sh user@host"}
folder=/opt/redalert2
health=http://127.0.0.1:${PORT:-8080}/healthz
version=$(date -u +%Y-%m-%d_%H-%M-%S)
cd "$(dirname "$0")/.."

if [ ! -f release/server/server.mjs ] || [ ! -f release/dist/index.html ]; then
    echo "Nothing to upload yet. First: npm run release" >&2
    exit 1
fi

originals=$(find release -type f ! -name ra2cd.mix \( -iname '*.mix' -o -iname '*.mmx' -o -iname '*.yro' -o -iname '*.bag' -o -iname '*.bik' \))
if [ -n "$originals" ]; then
    printf 'Files of the original game must not be passed on. Take them out of the folder public:\n%s\n' "$originals" >&2
    exit 1
fi

state=$(ssh "$target" "mkdir -p $folder/releases && { curl -fs $health || true; }")
matches=$(printf '%s' "$state" | sed -n 's/.*"matches":\([0-9]*\).*/\1/p')
if [ "${matches:-0}" -gt 0 ] && [ "${FORCE:-0}" != 1 ]; then
    echo "Matches running on the server: $matches. A restart ends them. Try later, or with FORCE=1." >&2
    exit 1
fi

# Without the times of the files: what did not change becomes a link to the version before and takes no space.
rsync -rlcz --stats --link-dest=../../current/ release/ "$target:$folder/releases/$version/"

ssh -t "$target" "
    cd $folder && chmod a+rx . releases && chmod -R a+rX releases/$version && ln -sfn releases/$version current || exit 1
    if ! systemctl cat redalert2 >/dev/null 2>&1; then
        echo 'Uploaded. The service comes next, see guides/deploy-vps.md'
        exit 0
    fi
    \$(test \$(id -u) = 0 || echo sudo) systemctl restart redalert2
    if curl -fs --retry 20 --retry-connrefused --retry-delay 1 $health; then
        echo; echo 'Version $version is running.'
    else
        echo 'The server does not answer. Its messages: journalctl -u redalert2 -n 30'
        exit 1
    fi
"
