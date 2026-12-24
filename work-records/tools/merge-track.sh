#!/bin/bash
# merge-track.sh TARGET SOURCE [REF] [BASE]: merges REF (HEAD) of the workspace SOURCE into the workspace TARGET.
# With BASE the common ancestor is that commit of SOURCE instead of the one that git finds (for histories that have nothing in common).
# Prints the files in conflict. The result is committed only if there is no conflict; otherwise the files with marks lie in the workspace, to be resolved by hand.
set -e
target=$1; source=$2; ref=${3:-HEAD}; base=$4
cd "$target"
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then echo "the target has uncommitted changes"; exit 2; fi
git fetch -q "$source" "$ref"; theirs=$(git rev-parse FETCH_HEAD)
subject="Take over $(basename "$source"): $(git log -1 --format=%s "$theirs")"
me=(-c user.name=Akxan -c "user.email=137117276+Akxan@users.noreply.github.com")
if [ -z "$base" ]; then
    git "${me[@]}" merge --no-edit -m "$subject" "$theirs" || { echo "== conflicts"; git diff --name-only --diff-filter=U; exit 1; }
    exit 0
fi
git fetch -q "$source" "$base" 2>/dev/null || true
out=$(git merge-tree --write-tree --name-only --merge-base="$base" HEAD "$theirs") && clean=1 || clean=0
tree=$(echo "$out" | head -1)
if [ $clean = 1 ]; then
    commit=$(git "${me[@]}" commit-tree "$tree" -p HEAD -m "$subject")
    git reset -q --hard "$commit"; git log -1 --oneline
else
    echo "== conflicts"; echo "$out" | sed -n '2,/^$/p' | sort -u
    git read-tree -u --reset "$tree"   # files with marks are in the workspace, everything is staged against HEAD
    exit 1
fi
