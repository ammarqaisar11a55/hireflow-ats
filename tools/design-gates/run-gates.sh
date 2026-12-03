#!/usr/bin/env bash
# Runs the ux-ui-agent-skills gates over HireFlow: static lints on the web source, then every render
# gate on fresh snapshots of each route. DS_REQUIRE_BROWSER=1: a missing browser is a failure, never
# a silent SKIPPED. Expects the web app (and API with demo seed) to be running.
#   tools/design-gates/run-gates.sh [out-dir]
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
KIT="${UX_KIT_DIR:-$ROOT/tools/ux-ui-kit}"
OUT="${1:-$ROOT/tools/design-gates/out}"
export DS_REQUIRE_BROWSER=1 UX_KIT_DIR="$KIT"
S="$KIT/scripts"
status=0
rm -rf "$OUT" && mkdir -p "$OUT/pages" "$OUT/logs"

echo "== static gates (apps/web/src)"
python3 "$S/lint_hardcodes.py" "$ROOT/apps/web/src" > "$OUT/logs/lint_hardcodes.txt" 2>&1 || status=1; tail -1 "$OUT/logs/lint_hardcodes.txt"
python3 "$S/lint_native_select.py" "$ROOT/apps/web/src" > "$OUT/logs/lint_native_select.txt" 2>&1 || status=1; tail -1 "$OUT/logs/lint_native_select.txt"
python3 "$S/check_no_emoji.py" "$ROOT/apps/web/src" "$ROOT/services/api/src" "$ROOT/design.md" > "$OUT/logs/check_no_emoji.txt" 2>&1 || status=1; tail -1 "$OUT/logs/check_no_emoji.txt"

echo "== snapshots"
(cd "$ROOT" && node tools/design-gates/snapshot.mjs "$OUT/pages") > "$OUT/logs/snapshot.txt" 2>&1 || { status=1; tail -5 "$OUT/logs/snapshot.txt"; }
echo "$(ls "$OUT/pages" | wc -l) pages"

echo "== render gates (directory)"
for g in verify_responsive verify_target_size verify_reduced_motion verify_overflow verify_spacing verify_mobile_first verify_keyboard; do
  extra=""; [ "$g" = verify_responsive ] && extra="--scale=1.25"
  node "$S/$g.mjs" "$OUT/pages" $extra > "$OUT/logs/$g.txt" 2>&1; code=$?
  other=$(grep -E '^\s+x ' "$OUT/logs/$g.txt" | grep -cv '\[D dead-arrows\]' || true)
  if [ "$g" = verify_keyboard ] && [ $code -ne 0 ] && [ "$other" = 0 ]; then
    # Snapshots carry no scripts, so arrow keys implemented in React read as dead there. Every other
    # keyboard finding still fails; dead arrows are re-tested on the running app instead.
    node "$ROOT/tools/design-gates/live-keyboard.mjs" > "$OUT/logs/live-keyboard.txt" 2>&1; code=$?
    echo "  static finding: arrow keys only; live check: $(tail -1 "$OUT/logs/live-keyboard.txt" | cut -c1-140)"
  fi
  [ $code -ne 0 ] && status=1
  echo "$g exit=$code :: $(grep -vE '^\s*$' "$OUT/logs/$g.txt" | tail -1 | cut -c1-160)"
done

echo "== render gates (per page)"
for g in verify_states axe_audit slop_tells taste_audit; do
  extra=""; { [ "$g" = slop_tells ] || [ "$g" = taste_audit ]; } && extra="--strict"
  fails=0
  for f in "$OUT"/pages/*.html; do
    n=$(basename "$f" .html)
    node "$S/$g.mjs" "$f" $extra > "$OUT/logs/$g.$n.txt" 2>&1 || { fails=$((fails+1)); echo "  $g failed on $n: $(grep -E 'HIGH|FAIL|x ' "$OUT/logs/$g.$n.txt" | head -2 | tr '\n' ' ' | cut -c1-200)"; }
  done
  [ $fails -ne 0 ] && status=1
  echo "$g: $(ls "$OUT"/pages/*.html | wc -l) pages, $fails failing"
done
exit $status
