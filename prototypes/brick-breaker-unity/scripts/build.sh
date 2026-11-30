#!/bin/bash
set -euo pipefail
UNITY_APP="${UNITY_EDITOR:-/Applications/Unity/Hub/Editor/6000.3.28f1/Unity.app/Contents/MacOS/Unity}"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== Building Brick Breaker 3D Unity WebGL ==="
"$UNITY_APP" -batchmode -quit -projectPath "$PROJECT_DIR" \
    -executeMethod BrickBreakerBuild.WebGL \
    -logFile "$PROJECT_DIR/Logs/build.log"

echo "=== Build Succeeded! Copying to game-oiyo public directory ==="
DEST_DIR="$PROJECT_DIR/../../public/prototypes/brick-breaker-unity"
mkdir -p "$DEST_DIR"
cp -R "$PROJECT_DIR/Builds/WebGL/"* "$DEST_DIR/"
node "$PROJECT_DIR/../../scripts/unity/patch-unity-index.mjs"
echo "=== Done! WebGL deployed to $DEST_DIR ==="
