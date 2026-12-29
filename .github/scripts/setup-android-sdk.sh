#!/usr/bin/env bash
# 安装 compileSdk / targetSdk 37 所需的 Android SDK 平台与 build-tools。
# 规格写作 platforms;android-37；2026 年起官方包名是 platforms;android-37.0，
# 因此按 sdkmanager 实际列表选择可安装的平台包。
set -euo pipefail

SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$SDK_ROOT" ]; then
  echo "ANDROID_HOME / ANDROID_SDK_ROOT 未设置，无法安装 Android SDK。"
  exit 1
fi

export ANDROID_HOME="$SDK_ROOT"
export ANDROID_SDK_ROOT="$SDK_ROOT"

SDKMANAGER=""
if [ -x "$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" ]; then
  SDKMANAGER="$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager"
elif command -v sdkmanager >/dev/null 2>&1; then
  SDKMANAGER="$(command -v sdkmanager)"
else
  echo "找不到 sdkmanager，无法安装 platforms 与 build-tools。"
  exit 1
fi

yes | "$SDKMANAGER" --sdk_root="$SDK_ROOT" --licenses >/dev/null || true

AVAILABLE="$("$SDKMANAGER" --sdk_root="$SDK_ROOT" --list)"
PLATFORM_PKG=""
if printf '%s\n' "$AVAILABLE" | grep -q 'platforms;android-37.0'; then
  PLATFORM_PKG="platforms;android-37.0"
elif printf '%s\n' "$AVAILABLE" | grep -q 'platforms;android-37'; then
  PLATFORM_PKG="platforms;android-37"
else
  echo "sdkmanager 列表中找不到 platforms;android-37 或 platforms;android-37.0。"
  exit 1
fi

BUILD_TOOLS_PKG=""
if printf '%s\n' "$AVAILABLE" | grep -q 'build-tools;37.0.0'; then
  BUILD_TOOLS_PKG="build-tools;37.0.0"
else
  BUILD_TOOLS_PKG="$(printf '%s\n' "$AVAILABLE" | sed -n 's/.*\(build-tools;37[^[:space:]]*\).*/\1/p' | head -n 1)"
fi
if [ -z "$BUILD_TOOLS_PKG" ]; then
  echo "sdkmanager 列表中找不到 build-tools;37.x。"
  exit 1
fi

echo "Installing $PLATFORM_PKG $BUILD_TOOLS_PKG platform-tools"
"$SDKMANAGER" --sdk_root="$SDK_ROOT" "$PLATFORM_PKG" "$BUILD_TOOLS_PKG" "platform-tools"

# 不要把 android-37.0 软链成 android-37：sdkmanager 会报 package 路径不一致。
# AGP 9 / compileSdk 37 可以直接使用 platforms/android-37.0。
if [ ! -d "$SDK_ROOT/platforms/android-37" ] && [ ! -d "$SDK_ROOT/platforms/android-37.0" ]; then
  echo "Android SDK 平台 37 安装失败。"
  exit 1
fi

BUILD_TOOLS_DIR="$(find "$SDK_ROOT/build-tools" -mindepth 1 -maxdepth 1 -type d -name '37*' | sort -V | tail -n 1)"
if [ -z "$BUILD_TOOLS_DIR" ] || [ ! -x "$BUILD_TOOLS_DIR/aapt2" ] || [ ! -x "$BUILD_TOOLS_DIR/apksigner" ]; then
  echo "未找到可用的 build-tools 37（需要 aapt2 与 apksigner）。"
  exit 1
fi

echo "ANDROID_HOME=$SDK_ROOT"
echo "Using build-tools: $BUILD_TOOLS_DIR"
