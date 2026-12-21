#!/usr/bin/env bash
set -euo pipefail

# The action runner normally supplies every action.yml input, including defaults.
# Apply those same defaults before invoking its pinned node24 entry point.
ruby -ryaml -rjson -e '
  action = YAML.safe_load_file(ARGV[0])
  puts JSON.generate(action.fetch("inputs").transform_values { |v| v.fetch("default", "").to_s })
' "$REVIEWER/action.yml" > "$EVIDENCE/inputs.json"

if [[ "$REPORT_MODE" == report ]]; then
  jq --arg path "$RUNNER_TEMP/lint-artifact/report.json" '.lint_report_path=$path' "$EVIDENCE/inputs.json" > "$EVIDENCE/inputs-updated.json"
  mv "$EVIDENCE/inputs-updated.json" "$EVIDENCE/inputs.json"
fi
node functional-tests/reviewer-330/run.mjs 2>&1 | tee "$EVIDENCE/action.log"
