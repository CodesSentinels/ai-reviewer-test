#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$EVIDENCE"
node functional-tests/reviewer-330/service.mjs > "$EVIDENCE/service.log" 2>&1 &
for _ in {1..40}; do
  if [[ -s "$EVIDENCE/ready" ]]; then exit 0; fi
  sleep .25
done
cat "$EVIDENCE/service.log"
exit 1
