#!/usr/bin/env bash
# 用 aapt2 校验 APK 包名、targetSdkVersion=37，以及合并后的最小权限白名单。
# 同时检查 uses-permission 与 uses-permission-sdk-23；发现定位、相机、录音等未知权限时立即失败。
set -euo pipefail

APK_PATH="${1:-}"
if [ -z "$APK_PATH" ] || [ ! -f "$APK_PATH" ]; then
  echo "未找到待校验 APK：$APK_PATH"
  exit 1
fi

# 允许单测注入模拟 aapt2；未注入时从 Android SDK build-tools 查找。
AAPT2="${AAPT2:-}"
if [ -z "$AAPT2" ]; then
  SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
  BUILD_TOOLS_DIR="$(find "$SDK_ROOT/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1)"
  AAPT2="$BUILD_TOOLS_DIR/aapt2"
fi
if [ ! -x "$AAPT2" ]; then
  echo "找不到 aapt2：$AAPT2"
  exit 1
fi

BADGING="$("$AAPT2" dump badging "$APK_PATH")"
PERMISSIONS_DUMP="$("$AAPT2" dump permissions "$APK_PATH")"

echo "$BADGING" | head -n 20
echo "$PERMISSIONS_DUMP"

PACKAGE_NAME="$(printf '%s\n' "$BADGING" | sed -n "s/^package: name='\([^']*\)'.*/\1/p" | head -n 1)"
TARGET_SDK="$(printf '%s\n' "$BADGING" | sed -n "s/^targetSdkVersion:'\([^']*\)'.*/\1/p" | head -n 1)"

if [ "$PACKAGE_NAME" != "com.aeroccc.gpglobe" ]; then
  echo "packageName 必须为 com.aeroccc.gpglobe，实际为：${PACKAGE_NAME:-<empty>}"
  exit 1
fi

if [ "$TARGET_SDK" != "37" ]; then
  echo "targetSdkVersion 必须为 37，实际为：${TARGET_SDK:-<empty>}"
  exit 1
fi

# 最小权限白名单：网络、网络状态、振动，以及 AndroidX 可能注入的本包动态广播权限。
ALLOWED_PERMISSIONS="$(cat <<'EOF'
android.permission.INTERNET
android.permission.ACCESS_NETWORK_STATE
android.permission.VIBRATE
com.aeroccc.gpglobe.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
EOF
)"

# 同时提取普通 uses-permission 与 maxSdk 场景下的 uses-permission-sdk-23。
mapfile -t FOUND_PERMISSIONS < <(
  printf '%s\n' "$PERMISSIONS_DUMP" \
    | sed -nE "s/.*uses-permission(-sdk-23)?: name='([^']+)'.*/\2/p" \
    | sort -u
)

if [ "${#FOUND_PERMISSIONS[@]}" -eq 0 ]; then
  echo "未能从 aapt2 dump permissions 解析到任何 uses-permission 或 uses-permission-sdk-23。"
  exit 1
fi

UNKNOWN=0
for permission in "${FOUND_PERMISSIONS[@]}"; do
  if ! printf '%s\n' "$ALLOWED_PERMISSIONS" | grep -Fxq "$permission"; then
    echo "发现未授权权限：$permission"
    UNKNOWN=1
  fi
done

if [ "$UNKNOWN" -ne 0 ]; then
  echo "合并后的权限清单超出最小白名单，已拦截。"
  exit 1
fi

for required in android.permission.INTERNET android.permission.ACCESS_NETWORK_STATE android.permission.VIBRATE; do
  if ! printf '%s\n' "${FOUND_PERMISSIONS[@]}" | grep -Fxq "$required"; then
    echo "缺少必要权限：$required"
    exit 1
  fi
done

echo "APK 包名、targetSdkVersion 与权限白名单校验通过。"
