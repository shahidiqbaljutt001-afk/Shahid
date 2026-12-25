#!/usr/bin/env bash
set -euo pipefail

# Build a signed Android APK (direct phone install) and signed AAB (Google Play Store)
# from your live published ROYAL JUTT HTTPS URL.
# Requirements: Node.js 18+, Java JDK 17+, Android SDK (Bubblewrap installs/locates build-tools).

if [ $# -lt 1 ]; then
  echo "Usage: $0 https://your-published-app-url.run.app"
  exit 1
fi

APP_URL="${1%/}"
OUT_DIR="${2:-./android-build}"
mkdir -p "$OUT_DIR"
cd "$OUT_DIR"

echo "1) Initializing ROYAL JUTT Android TWA project (com.royaljutt.app) from ${APP_URL}/manifest.json ..."
npx --yes @bubblewrap/cli init --manifest="${APP_URL}/manifest.json"

echo "2) Building signed Android APK (app-release-signed.apk) & Play Store AAB (app-release-bundle.aab)..."
npx --yes @bubblewrap/cli build

echo ""
echo "3) Signing Key SHA-256 Fingerprint (paste this into Control Center -> Play Store for full-screen TWA):"
if [ -f "./android.keystore" ] && command -v keytool >/dev/null 2>&1; then
  keytool -list -v -keystore ./android.keystore -alias android 2>/dev/null | grep -E "SHA256:" || true
fi

echo ""
echo "Done! Generated files in ${OUT_DIR}:"
echo " - Direct Android Phone Install: ${OUT_DIR}/app-release-signed.apk"
echo " - Google Play Store Bundle:     ${OUT_DIR}/app-release-bundle.aab"
