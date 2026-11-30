#!/usr/bin/env bash
set -e
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
UNITY_BIN="${UNITY_EDITOR:-/Applications/Unity/Hub/Editor/6000.3.28f1/Unity.app/Contents/MacOS/Unity}"
LOG_FILE="$PROJECT_DIR/build_webgl.log"
BUILD_OUTPUT="$PROJECT_DIR/../../public/prototypes/space-pinball-unity"

echo "=== Building Space Pinball 3D Unity WebGL ==="
"$UNITY_BIN" \
  -batchmode \
  -quit \
  -projectPath "$PROJECT_DIR" \
  -executeMethod SpacePinball.Editor.SpacePinballBuild.BuildWebGL \
  -logFile "$LOG_FILE"

echo "=== Build Succeeded! Copying to game-oiyo public directory ==="
mkdir -p "$BUILD_OUTPUT"
cp -R "$PROJECT_DIR/Builds/WebGL/"* "$BUILD_OUTPUT/"
node "$BUILD_OUTPUT/../../../scripts/unity/patch-unity-index.mjs"
# drop the ~1GB Library cache after a build (the 2026-11-21 disk-full lesson); KEEP_LIBRARY=1 keeps it
if [ "${KEEP_LIBRARY:-0}" != "1" ]; then rm -rf "$PROJECT_DIR/Library" "$PROJECT_DIR/Builds" "$PROJECT_DIR/Temp"; fi
echo "=== Done! WebGL deployed to $BUILD_OUTPUT ==="
