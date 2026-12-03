#!/usr/bin/env bash
# One-time setup of the Android release signing key and the GitHub Actions secrets that use it.
#
#   tools/release/setup-android-signing.sh [owner/repo]
#
# It asks for a password (never echoed, never written to disk or to the shell history), then:
#   1. creates a 4096-bit RSA release key in ~/.hireflow/hireflow-release.jks (outside the repository),
#      or reuses that file if it already exists;
#   2. sets the repository secrets ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD,
#      ANDROID_KEY_ALIAS and ANDROID_KEY_PASSWORD;
#   3. sets the repository variable ANDROID_SIGNING_CERT_SHA256, so the release workflow refuses an APK
#      signed by any other key.
#
# Keep a backup of the keystore and its password somewhere safe (a password manager). Every future
# update must be signed with this same key; if it is lost, installed apps can never update in place.
set -euo pipefail

REPO="${1:-ammarqaisar11a55/hireflow-ats}"
KS_DIR="${HIREFLOW_KEYSTORE_DIR:-$HOME/.hireflow}"
KS="$KS_DIR/hireflow-release.jks"
ALIAS="hireflow"

for cmd in keytool gh base64; do
  command -v "$cmd" >/dev/null || { echo "Missing $cmd. Install it and run this again." >&2; exit 1; }
done
gh auth status >/dev/null 2>&1 || { echo "Run 'gh auth login' first." >&2; exit 1; }

if [ -f "$KS" ]; then
  echo "Using the existing release key at $KS."
  read -rsp "Password for that keystore: " HF_STOREPASS; echo
else
  echo "Creating a new release key at $KS."
  read -rsp "Choose a keystore password (at least 8 characters): " HF_STOREPASS; echo
  read -rsp "Type it again: " confirm; echo
  [ "$HF_STOREPASS" = "$confirm" ] || { echo "The passwords did not match." >&2; exit 1; }
  [ "${#HF_STOREPASS}" -ge 8 ] || { echo "Use at least 8 characters." >&2; exit 1; }
  unset confirm
  mkdir -p "$KS_DIR" && chmod 700 "$KS_DIR"
  export HF_STOREPASS
  # PKCS12 keeps one password for the store and the key.
  keytool -genkeypair -keystore "$KS" -storetype PKCS12 -alias "$ALIAS" \
    -keyalg RSA -keysize 4096 -validity 10000 \
    -dname "CN=HireFlow ATS Release, O=HireFlow ATS" \
    -storepass:env HF_STOREPASS -keypass:env HF_STOREPASS >/dev/null
  chmod 600 "$KS"
fi
export HF_STOREPASS

# Fails here (before anything is uploaded) if the password is wrong.
CERT=$(keytool -list -v -keystore "$KS" -alias "$ALIAS" -storepass:env HF_STOREPASS \
  | awk '/SHA256:/ && !seen { print $2; seen = 1 }' | tr -d ':' | tr '[:upper:]' '[:lower:]')
[ -n "$CERT" ] || { echo "Could not read the certificate from $KS." >&2; exit 1; }

echo "Setting secrets on $REPO..."
base64 -w0 "$KS" | gh secret set ANDROID_KEYSTORE_BASE64 -R "$REPO"
printf '%s' "$HF_STOREPASS" | gh secret set ANDROID_KEYSTORE_PASSWORD -R "$REPO"
printf '%s' "$HF_STOREPASS" | gh secret set ANDROID_KEY_PASSWORD -R "$REPO"
printf '%s' "$ALIAS" | gh secret set ANDROID_KEY_ALIAS -R "$REPO"
gh variable set ANDROID_SIGNING_CERT_SHA256 -R "$REPO" --body "$CERT"
unset HF_STOREPASS

echo "Done. Signing certificate SHA-256: $CERT"
echo "Back up $KS and its password now; every future release must be signed with this key."
