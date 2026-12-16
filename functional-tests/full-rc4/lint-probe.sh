#!/usr/bin/env bash
set -euo pipefail
reviewer=${1:?provide the pinned reviewer checkout}
output=${2:?provide the lint report output file}
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
git -C "$fixture" init -q
git -C "$fixture" config user.name 'Reviewer fixture'
git -C "$fixture" config user.email 'reviewer-fixture@example.invalid'
printf '{"type":"module"}\n' > "$fixture/package.json"
cat > "$fixture/eslint.config.mjs" <<'JS'
export default [{ files: ['**/*.js'], rules: { 'no-unused-vars': 'error' } }]
JS
printf '{"compilerOptions":{"strict":true},"include":["*.ts"]}\n' > "$fixture/tsconfig.json"
git -C "$fixture" add .
git -C "$fixture" commit -qm base
base=$(git -C "$fixture" rev-parse HEAD)
cat > "$fixture/cart.js" <<'JS'
const unusedCount=1
debugger
export    function countCart(items){return items.length}
JS
printf "export const discount: number = 'five';\n" > "$fixture/discount.ts"
git -C "$fixture" add .
git -C "$fixture" commit -qm issues
head=$(git -C "$fixture" rev-parse HEAD)
node "$reviewer/dist/lint-report/index.js" --repo-root "$fixture" --base-sha "$base" --head-sha "$head" --out "$output" --tools eslint,biome,tsc,prettier
node --input-type=module - "$output" <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const { results, toolSummaries } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
console.log(JSON.stringify({ results, toolSummaries }, null, 2))
for (const tool of ['ESLint', 'Biome', 'TypeScript', 'Prettier']) {
  assert.ok(results.some(result => result.tool === tool), `Expected a real ${tool} finding`)
}
assert.ok(results.some(result => result.tool === 'TypeScript' && result.ruleId === 'TS2322'))
assert.ok(results.every(result => !result.file.includes('..') && !result.file.startsWith('/')))
JS
