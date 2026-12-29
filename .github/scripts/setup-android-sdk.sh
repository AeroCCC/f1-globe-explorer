#!/usr/bin/env bash
# 安装 compileSdk / targetSdk 37 所需的 Android SDK 平台与 build-tools。
# 复用 runner 预装的 ANDROID_HOME / ANDROID_SDK_ROOT 与命令行工具，绝不请求已废弃软件包。
# 规格写作 platforms;android-37；2026 年起官方包名是 platforms;android-37.0，
# 因此按 sdkmanager 实际列表选择可安装的平台包。
set -euo pipefail

# ubuntu-latest 默认把 SDK 放在 /usr/local/lib/android/sdk；若环境变量为空则回退到该路径。
SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$SDK_ROOT" ] && [ -d /usr/local/lib/android/sdk ]; then
  SDK_ROOT="/usr/local/lib/android/sdk"
fi
if [ -z "$SDK_ROOT" ] || [ ! -d "$SDK_ROOT" ]; then
  echo "ANDROID_HOME / ANDROID_SDK_ROOT 未设置，且找不到预装 Android SDK。"
  exit 1
fi

export ANDROID_HOME="$SDK_ROOT"
export ANDROID_SDK_ROOT="$SDK_ROOT"

# 后续步骤需要同一套 SDK 路径；写入 GITHUB_ENV，避免只在本脚本进程内生效。
if [ -n "${GITHUB_ENV:-}" ]; then
  {
    echo "ANDROID_HOME=$SDK_ROOT"
    echo "ANDROID_SDK_ROOT=$SDK_ROOT"
  } >> "$GITHUB_ENV"
fi

find_sdkmanager() {
  if [ -x "$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager" ]; then
    printf '%s\n' "$SDK_ROOT/cmdline-tools/latest/bin/sdkmanager"
    return 0
  fi

  # GitHub ubuntu-latest 常见布局是 cmdline-tools/16.0/bin/sdkmanager，而不是 latest。
  local versioned
  versioned="$(find "$SDK_ROOT/cmdline-tools" -mindepth 2 -maxdepth 3 -type f -name sdkmanager 2>/dev/null | sort -V | tail -n 1 || true)"
  if [ -n "$versioned" ] && [ -x "$versioned" ]; then
    printf '%s\n' "$versioned"
    return 0
  fi

  if command -v sdkmanager >/dev/null 2>&1; then
    command -v sdkmanager
    return 0
  fi

  return 1
}

SDKMANAGER="$(find_sdkmanager || true)"
if [ -z "$SDKMANAGER" ]; then
  echo "找不到 sdkmanager，无法安装 platforms 与 build-tools。"
  exit 1
fi

echo "Using sdkmanager: $SDKMANAGER"
yes | "$SDKMANAGER" --sdk_root="$SDK_ROOT" --licenses >/dev/null || true

# --list 可能把警告打到 stdout，因此合并 stderr 后再匹配包名。
AVAILABLE="$("$SDKMANAGER" --sdk_root="$SDK_ROOT" --list 2>&1 || true)"
PLATFORM_PKG=""
if printf '%s\n' "$AVAILABLE" | grep -q 'platforms;android-37.0'; then
  PLATFORM_PKG="platforms;android-37.0"
elif printf '%s\n' "$AVAILABLE" | grep -q 'platforms;android-37'; then
  PLATFORM_PKG="platforms;android-37"
fi

BUILD_TOOLS_PKG=""
if printf '%s\n' "$AVAILABLE" | grep -q 'build-tools;37.0.0'; then
  BUILD_TOOLS_PKG="build-tools;37.0.0"
else
  BUILD_TOOLS_PKG="$(printf '%s\n' "$AVAILABLE" | sed -n 's/.*\(build-tools;37[^[:space:]]*\).*/\1/p' | head -n 1)"
fi

install_sdk_package() {
  local package_name="$1"
  echo "Installing $package_name"
  # sdkmanager 在找不到包时有时只给 Warning 仍返回 0，因此安装后必须再检查目录。
  "$SDKMANAGER" --sdk_root="$SDK_ROOT" "$package_name" || true
}

if [ -n "$PLATFORM_PKG" ]; then
  install_sdk_package "$PLATFORM_PKG"
else
  echo "sdkmanager --list 未列出 platforms;android-37(.0)，改为按已知包名依次尝试安装。"
  install_sdk_package "platforms;android-37.0"
  if [ ! -d "$SDK_ROOT/platforms/android-37.0" ] && [ ! -d "$SDK_ROOT/platforms/android-37" ]; then
    install_sdk_package "platforms;android-37"
  fi
fi

if [ -n "$BUILD_TOOLS_PKG" ]; then
  install_sdk_package "$BUILD_TOOLS_PKG"
else
  echo "sdkmanager --list 未列出 build-tools;37.x，改为尝试安装 build-tools;37.0.0。"
  install_sdk_package "build-tools;37.0.0"
fi

install_sdk_package "platform-tools"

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
