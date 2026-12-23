#!/bin/sh
# Puts main on the site. Each file gets the commit in its address, so nobody keeps an old script next to a new page.
set -e
cd "$(dirname "$0")/.."; [ "$(git branch --show-current)" = main ] && [ -z "$(git status --porcelain)" ]
V=$(git rev-parse --short HEAD); I=$(mktemp); trap 'rm -f "$I"' EXIT
export GIT_INDEX_FILE="$I"; git read-tree HEAD
B=$(sed -E "s#(src|href)=\"([a-z]+\.(js|css))\"#\1=\"\2?v=$V\"#g" index.html | git hash-object -w --stdin)
git update-index --cacheinfo "100644,$B,index.html"; TREE=$(git write-tree)
C=$(git commit-tree "$TREE" -p origin/gh-pages -p HEAD -m "Site at $V")
git push origin "$C:refs/heads/gh-pages"
