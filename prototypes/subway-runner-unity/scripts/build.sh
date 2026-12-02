#!/bin/bash
set -euo pipefail
UNITY_APP="${UNITY_EDITOR:-/Applications/Unity/Hub/Editor/6000.3.28f1/Unity.app/Contents/MacOS/Unity}"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== Building Subway Runner 3D Unity WebGL ==="
"$UNITY_APP" -batchmode -quit -projectPath "$PROJECT_DIR" \
    -executeMethod SubwayRunnerBuild.WebGL \
    -logFile "$PROJECT_DIR/Logs/build.log"

echo "=== Build Succeeded! Copying to game-oiyo public directory ==="
DEST_DIR="$PROJECT_DIR/../../public/prototypes/subway-runner-unity"
mkdir -p "$DEST_DIR"
cp -R "$PROJECT_DIR/Builds/WebGL/"* "$DEST_DIR/"
node "$PROJECT_DIR/../../scripts/unity/patch-unity-index.mjs"
# drop the ~1GB Library cache after a build (the 2026-11-21 disk-full lesson); KEEP_LIBRARY=1 keeps it
if [ "${KEEP_LIBRARY:-0}" != "1" ]; then rm -rf "$PROJECT_DIR/Library" "$PROJECT_DIR/Builds" "$PROJECT_DIR/Temp"; fi
echo "=== Done! WebGL deployed to $DEST_DIR ==="
