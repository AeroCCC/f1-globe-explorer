#!/usr/bin/env bash
# 校验 Release APK 内嵌前端静态资源中的 API 基址为有效 https://，且不含 http:// 生产 API。
set -euo pipefail

APK_PATH="${1:-}"
if [ -z "$APK_PATH" ] || [ ! -f "$APK_PATH" ]; then
  echo "未找到待校验 APK：$APK_PATH"
  exit 1
fi

EXPECTED_API="${VITE_API_BASE_URL:-}"
if [ -z "$EXPECTED_API" ]; then
  EXPECTED_API="$(sed -n 's/^VITE_API_BASE_URL=//p' .env.android | tr -d '\r' | tail -n 1)"
fi
EXPECTED_API="$(printf '%s' "$EXPECTED_API" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')"

case "$EXPECTED_API" in
  https://*) ;;
  *)
    echo "生产 API 基址必须是非空 https:// 地址。"
    exit 1
    ;;
esac

WORKDIR="$(mktemp -d)"
cleanup() {
  rm -rf "$WORKDIR"
}
trap cleanup EXIT

unzip -q "$APK_PATH" -d "$WORKDIR"

ASSET_ROOT="$WORKDIR/assets"
if [ ! -d "$ASSET_ROOT" ]; then
  echo "APK 内未找到 assets 目录。"
  exit 1
fi

if ! grep -R --binary-files=text -F "$EXPECTED_API" "$ASSET_ROOT" >/dev/null; then
  echo "APK 内嵌前端资源未包含预期 https:// API 基址。"
  exit 1
fi

HTTP_API="$(printf '%s' "$EXPECTED_API" | sed 's#^https://#http://#')"
if grep -R --binary-files=text -F "$HTTP_API" "$ASSET_ROOT" >/dev/null; then
  echo "APK 内嵌前端资源包含 http:// 生产 API，已拦截。"
  exit 1
fi

echo "APK 内嵌 API 基址 https 校验通过。"
