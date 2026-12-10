#!/usr/bin/env bash
set -euo pipefail
umask 077

m0_sha=27880220a9390f94132819751c454cdf64ea9ec4
m1_sha=ca9c0e7c24bae699da5dc7fe57d251890e433d53
compare_sha=dc4252fdbbd2f79074b391068a78afe5ed4b1652

fail() {
  printf '%s\n' "$*" >&2
  exit 1
}

enter_checkout() {
  cd "$1"
  local actual
  actual=$(git rev-parse HEAD)
  [[ "$actual" == "$2" ]] || fail "当前版本为 $actual，预期 $2"
  [[ -z $(git diff --name-only HEAD -- src evals schemas package.json package-lock.json) ]] ||
    fail '请使用源码干净的独立 checkout'
}

completed_replay() {
  node - "$1" <<'NODE'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = process.argv[2]
const directories = fs.readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory())
assert.equal(directories.length, 1)
const replay = path.join(root, directories[0].name)
const summary = JSON.parse(fs.readFileSync(path.join(replay, 'summary.json'), 'utf8'))
assert.equal(summary.total, 8)
assert.equal(summary.succeeded, summary.total)
assert.equal(summary.failed + summary.skipped, 0)
for (const file of ['scores.json', 'report.json', 'report.md']) {
  assert.ok(fs.statSync(path.join(replay, file)).size > 0, file)
}
assert.equal(fs.readdirSync(path.join(replay, 'run-records')).length, summary.total)
process.stdout.write(replay)
NODE
}

mode=${1:-}
case "$mode" in
  m0)
    [[ $# -eq 2 ]] || fail '用法  run.sh m0 <M0 checkout>'
    enter_checkout "$2" "$m0_sha"
    npm test -- --runInBand
    npm run lint
    npm run build
    npm run package
    npm run smoke
    ;;
  m1|compare)
    [[ $# -eq 2 ]] || fail '用法  run.sh m1|compare <对应 checkout>'
    if [[ "$mode" == m1 ]]; then
      enter_checkout "$2" "$m1_sha"
    else
      enter_checkout "$2" "$compare_sha"
    fi
    cd evals
    evidence=$(mktemp -d "${TMPDIR:-/tmp}/reviewer-278-${mode}.XXXXXX")
    printf '证据目录 %s\n' "$evidence"
    export EVALS_DB_URL="file:$evidence/evals.db"
    if [[ "$mode" == m1 ]]; then
      npm run check
      npm run harness:typecheck
      npm run validate -- fixtures/mock datasets/seeded-v1
      npm run spike:m1-2a
      npm run replay -- --out "$evidence/baseline"
      completed_replay "$evidence/baseline"
      printf '\n'
      budget_exit=0
      npm run replay -- --concurrency 1 --max-tokens 1 --out "$evidence/budget" || budget_exit=$?
      [[ "$budget_exit" == 2 ]] || fail "预期预算中止退出码 2，实际为 $budget_exit"
    else
      node --test test/compare.test.ts test/flow.test.ts test/report.test.ts
      npm run replay -- --out "$evidence/baseline"
      npm run replay -- --out "$evidence/no-config" --repo-config none
      baseline=$(completed_replay "$evidence/baseline")
      no_config=$(completed_replay "$evidence/no-config")
      npm run compare -- --a "$baseline" --b "$no_config" --label-a '有仓库配置' \
        --label-b '无仓库配置' --out "$evidence/report"
      test -s "$evidence/report/compare.json"
      test -s "$evidence/report/compare.md"
    fi
    ;;
  records)
    [[ $# -ge 3 && $# -le 4 ]] || fail '用法  run.sh records <录制版本 checkout> <下载目录> [--require-lint]'
    lint_requirement=${4:-}
    [[ -z "$lint_requirement" || "$lint_requirement" == --require-lint ]] || fail '未知验收参数'
    record_dir=$(cd "$3" && pwd -P)
    cd "$2"
    evidence=$(mktemp -d "${TMPDIR:-/tmp}/reviewer-278-records.XXXXXX")
    printf '私有证据目录 %s\n' "$evidence"
    npm run --silent records:check -- --root "$record_dir" --json > "$evidence/check.json"
    npm run replay -- --out "$evidence/replay" "$record_dir/full"
    node - "$evidence/check.json" "$lint_requirement" <<'NODE'
const assert = require('node:assert/strict')
const fs = require('node:fs')
const report = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const mandatory = ['full_review', 'incremental_review', 'repo_config', 'tool_calls',
  'dropped_findings', 'no_findings', 'files_skipped']
if (process.argv[3] === '--require-lint') mandatory.push('lint_report')
const missing = mandatory.filter(scene => !report.coverage[scene]?.length)
assert.equal(report.schemasChecked, true)
assert.ok(report.counts.records.full > 0, '缺少 full 档记录')
assert.ok(report.counts.records.metadata > 0, '缺少 metadata 档记录')
assert.equal(report.counts.snapshots, report.counts.records.full)
assert.deepEqual(missing, [], '缺少必测录制场景')
console.log(`记录校验通过。待人工复核的令牌疑似项 ${report.notes.length} 条。`)
NODE
    ;;
  *) fail '用法  run.sh m0|m1|compare|records ...' ;;
esac
