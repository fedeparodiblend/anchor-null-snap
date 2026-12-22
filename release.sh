#!/bin/bash
# Builds the release files from the committed scripts and publishes them on GitHub.
#   ./release.sh --build "What changed"   only builds dist/
#   ./release.sh "What changed"           builds, tags, pushes and publishes
set -euo pipefail
cd "$(dirname "$0")"

REPO="fedeparodiblend/anchor-null-snap"
BUILD_ONLY=false
if [ "${1:-}" = "--build" ]; then BUILD_ONLY=true; shift; fi
NOTES="${1:?Usage: ./release.sh [--build] \"What changed\"}"

rm -rf dist
mkdir dist
# version.json is what the panels read. The notes are shown as is, so they are
# limited to plain text that needs no JSON escaping.
python3 - "$NOTES" <<'PY'
import json, re, shutil, sys, zipfile
notes = sys.argv[1]
if not notes.isascii() or re.search(r'["\\{}\n]', notes):
    sys.exit("Notes must be one line of plain ASCII, without quotes, backslashes or braces.")
info = {}
with zipfile.ZipFile("dist/Anchor-Snap-and-Null-Snap.zip", "w", zipfile.ZIP_DEFLATED) as package:
    for name in ("Anchor Snap", "Null Snap"):
        path, asset = f"{name}/{name}.jsx", name.replace(" ", "")
        data = open(path, "rb").read()
        data.decode("ascii")
        version = re.search(rb'var scriptversion = "(\d+\.\d+\.\d+)";', data).group(1).decode()
        info[asset] = {"version": version, "size": len(data), "notes": notes}
        shutil.copyfile(path, f"dist/{asset}.jsx")
        package.write(path, f"{name}.jsx")
    package.write("LICENSE", "LICENSE.txt")
json.dump(info, open("dist/version.json", "w"), indent=2)
a, n = info["AnchorSnap"]["version"], info["NullSnap"]["version"]
open("dist/tag.txt", "w").write(f"anchor-{a}-null-{n}")
open("dist/title.txt", "w").write(f"Anchor Snap {a} / Null Snap {n}")
PY
TAG="$(cat dist/tag.txt)"; TITLE="$(cat dist/title.txt)"
rm dist/tag.txt dist/title.txt
echo "$TITLE  ($TAG)"
if $BUILD_ONLY; then exit 0; fi

if [ -n "$(git status --porcelain)" ]; then echo "Commit the changes first." >&2; exit 1; fi
if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then echo "$TAG exists: raise scriptversion." >&2; exit 1; fi
git tag "$TAG"
git push origin main "$TAG"
gh release create "$TAG" --repo "$REPO" --title "$TITLE" --notes "$NOTES" \
    dist/Anchor-Snap-and-Null-Snap.zip dist/AnchorSnap.jsx dist/NullSnap.jsx dist/version.json
