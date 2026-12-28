#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_NAME="Portfolio Local Orkestra Coder"
VERSION="$(node -p "require('${ROOT_DIR}/package.json').version")"
ARCH="$(uname -m)"
if [[ "${ARCH}" == "arm64" ]]; then
  DMG_ARCH="aarch64"
else
  DMG_ARCH="${ARCH}"
fi

APP_BUNDLE="${ROOT_DIR}/target/release/bundle/macos/${APP_NAME}.app"
DMG_DIR="${ROOT_DIR}/target/release/bundle/dmg"
DMG_PATH="${DMG_DIR}/${APP_NAME}_${VERSION}_${DMG_ARCH}.dmg"
SHA_PATH="${DMG_PATH}.sha256"

cd "${ROOT_DIR}"

echo "==> Building static UI and Rust release .app bundle..."
npx tauri build --bundles app

if [[ ! -d "${APP_BUNDLE}" ]]; then
  echo "ERROR: Expected app bundle not found at ${APP_BUNDLE}" >&2
  exit 1
fi

echo "==> Applying deep ad-hoc bundle signature (binds Info.plist & sealed resources)..."
codesign --force --deep --sign - "${APP_BUNDLE}"

echo "==> Verifying bundle signature strictly..."
codesign --verify --deep --strict --verbose=2 "${APP_BUNDLE}"

echo "==> Creating compressed macOS .dmg..."
mkdir -p "${DMG_DIR}"
rm -f "${DMG_PATH}" "${SHA_PATH}"

STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "${STAGE_DIR}"' EXIT

cp -R "${APP_BUNDLE}" "${STAGE_DIR}/"
ln -s /Applications "${STAGE_DIR}/Applications"

hdiutil create \
  -volname "${APP_NAME}" \
  -srcfolder "${STAGE_DIR}" \
  -ov \
  -format UDZO \
  -imagekey zlib-level=9 \
  "${DMG_PATH}"

echo "==> Verifying DMG integrity..."
hdiutil verify "${DMG_PATH}"

(
  cd "${DMG_DIR}"
  shasum -a 256 "$(basename "${DMG_PATH}")" > "$(basename "${SHA_PATH}")"
)

echo "==> Done:"
ls -lh "${DMG_PATH}"
cat "${SHA_PATH}"
