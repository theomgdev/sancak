#!/bin/sh
# Stamp the entry script with a build id (busts the Pages cache), commit and push.
set -e
cd "$(dirname "$0")/.."
v=$(date +%s)
sed -i -E "s#src/main\.js(\?v=[0-9]+)?#src/main.js?v=$v#" index.html
sed -i -E "s#(css/[a-z-]+\.css)(\?v=[0-9]+)?\"#\1?v=$v\"#g" index.html
node tools/stamp.mjs
git add -A
git -c user.name="theomgdev" -c user.email="theomgdev@users.noreply.github.com" commit -qm "$1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push -q origin main
git log --oneline -1
