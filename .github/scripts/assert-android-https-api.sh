#!/usr/bin/env bash
# 校验 Release APK 内嵌前端静态资源中的 API 基址为有效 https://，且不含 http:// 生产 API。
# 不能只因为分享落地页与 API 同域就放行：必须同时看到该 https 基址和 /api/circuits 请求路径。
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
EXPECTED_API="$(printf '%s' "$EXPECTED_API" | sed 's/^[[:space:]]*//;s/[[:space:]]*$//;s#/*$##')"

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

# Vite 会把 VITE_API_BASE_URL 与 /api/circuits 分别打进产物，运行时再拼接。
# 仅命中同域分享地址不够，必须同时存在 https API 基址和真实 API 路径。
if ! grep -R --binary-files=text -F "$EXPECTED_API" "$ASSET_ROOT" >/dev/null; then
  echo "APK 内嵌前端资源未包含预期 https:// API 基址。"
  exit 1
fi

if ! grep -R --binary-files=text -F "/api/circuits" "$ASSET_ROOT" >/dev/null; then
  echo "APK 内嵌前端资源未包含 /api/circuits 请求路径，不能仅凭同域分享地址放行。"
  exit 1
fi

HTTP_API="$(printf '%s' "$EXPECTED_API" | sed 's#^https://#http://#')"
if grep -R --binary-files=text -F "$HTTP_API" "$ASSET_ROOT" >/dev/null; then
  echo "APK 内嵌前端资源包含 http:// 生产 API，已拦截。"
  exit 1
fi

echo "APK 内嵌 API 基址 https 校验通过。"
