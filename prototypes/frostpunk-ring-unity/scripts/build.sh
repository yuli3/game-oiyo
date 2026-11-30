#!/bin/sh
set -eu
project=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
editor=${UNITY_EDITOR:-/Applications/Unity/Hub/Editor/6000.3.28f1/Unity.app/Contents/MacOS/Unity}
if [ ! -x "$editor" ]; then
  echo 'Unity 6000.3.28f1 Editor missing' >&2
  exit 2
fi
mkdir -p "$project/Logs"
"$editor" -batchmode -quit -projectPath "$project" -executeMethod FrostpunkBuild.WebGL -logFile "$project/Logs/webgl.log"
rm -rf "$project/../../public/prototypes/frostpunk-ring-unity"
mkdir -p "$project/../../public/prototypes/frostpunk-ring-unity"
cp -R "$project/Builds/WebGL/"* "$project/../../public/prototypes/frostpunk-ring-unity/"
node "$project/../../public/prototypes/frostpunk-ring-unity/../../../scripts/unity/patch-unity-index.mjs"
# drop the ~1GB Library cache after a build (the 2026-11-21 disk-full lesson); KEEP_LIBRARY=1 keeps it
if [ "${KEEP_LIBRARY:-0}" != "1" ]; then rm -rf "$project/Library" "$project/Builds" "$project/Temp"; fi
echo "WEBGL STAGED: public/prototypes/frostpunk-ring-unity/"
