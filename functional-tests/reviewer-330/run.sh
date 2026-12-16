#!/usr/bin/env bash
set -euo pipefail

# The action runner normally supplies every action.yml input, including defaults.
# Apply those same defaults before invoking its pinned node24 entry point.
ruby -ryaml -rjson -e '
  action = YAML.safe_load_file(ARGV[0])
  puts JSON.generate(action.fetch("inputs").transform_values { |v| v.fetch("default", "").to_s })
' "$REVIEWER/action.yml" > "$EVIDENCE/inputs.json"

node functional-tests/reviewer-330/run.mjs 2>&1 | tee "$EVIDENCE/action.log"
