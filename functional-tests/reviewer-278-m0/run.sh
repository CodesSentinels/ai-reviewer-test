#!/usr/bin/env bash
set -euo pipefail

revision=fcd8975f1bf97d4f319f18f957dec1f5a3d65247
mode=${1:-}
checkout=${2:?Usage: run.sh upstream|records <reviewer checkout> [records directory]}
case "$mode" in
  upstream)
    cd "$checkout"
    [[ $(git rev-parse HEAD) == "$revision" ]]
    ESLINT_USE_FLAT_CONFIG=false npm run lint -- --no-eslintrc --config .eslintrc.json
    npm run build
    npm run package:github
    npm test -- --runInBand --testTimeout=20000 --runTestsByPath \
      __tests__/review-run-contract.test.ts __tests__/review-plan-types.test.ts \
      __tests__/review-golden.test.ts __tests__/review-compute-publish.test.ts \
      __tests__/review-deterministic-order.test.ts __tests__/review-head-freshness.test.ts \
      __tests__/run-review.test.ts __tests__/recording-platform.test.ts \
      __tests__/replay-platform.test.ts __tests__/run-record.test.ts \
      __tests__/run-record-writes.test.ts __tests__/run-record-findings.test.ts \
      __tests__/run-recording.test.ts __tests__/run-record-data-boundary.test.ts \
      __tests__/repo-config.test.ts __tests__/bot-chat-result.test.ts \
      __tests__/model-call-recording.test.ts __tests__/model-config.test.ts \
      __tests__/router-model-client.test.ts __tests__/cost.test.ts \
      __tests__/replay-cli.test.ts __tests__/replay-sample.test.ts \
      __tests__/snapshot-review.test.ts __tests__/run-record-store.test.ts \
      __tests__/run-record-oss.test.ts __tests__/run-record-check.test.ts \
      __tests__/usage-report.test.ts __tests__/lint-report-schema.test.ts \
      __tests__/characterization/main.characterization.test.ts
    ;;
  records)
    records=$(cd "${3:?Path to downloaded records is required}" && pwd -P)
    cd "$checkout"
    [[ $(git rev-parse HEAD) == "$revision" ]]
    umask 077
    evidence=$(mktemp -d "${TMPDIR:-/tmp}/reviewer-278-m0-evidence.XXXXXX")
    printf 'Evidence: %s\n' "$evidence"
    npm run --silent records:check -- --root "$records" --json > "$evidence/records-check.json"
    npm run replay -- --jobs 3 --out "$evidence/replay" "$records/full"
    node - "$evidence/records-check.json" <<'NODE'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { counts, coverage, problems, notes, schemasChecked } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
assert.ok(schemasChecked && problems.length === 0)
assert.ok(counts.records.metadata > 0, 'A metadata record is required to verify its data boundary')
assert.equal(counts.records.full, counts.snapshots)
const required = ['full_review', 'incremental_review', 'repo_config', 'tool_calls', 'files_skipped', 'dropped_findings', 'no_findings']
assert.deepEqual(required.filter(scenario => !coverage[scenario]?.length), [], 'Missing live scenarios')
console.log(JSON.stringify({ counts, reviewNotes: notes.length }))
NODE
    ;;
  *) printf 'Usage: run.sh upstream|records <reviewer checkout> [records directory]\n' >&2; exit 2 ;;
esac
