#!/usr/bin/env bash
set -euo pipefail
root=$(git rev-parse --show-toplevel)
suite=${GH330_SUITE:-test/ai-reviewer-330-github}
repo=CodesSentinels/ai-reviewer-test
reviewer_label=${GH330_REVIEWER_LABEL:-v0.3.0-rc.3}
instance=${GH330_INSTANCE:-r11}
root_remote=$(git -C "$root" remote get-url origin)
workspace=${GH330_PROBE_DIR:-"${TMPDIR:-/tmp}/reviewer-330-probes-$instance"}
mkdir -p "$workspace"
cd "$workspace"
operation=${1:?Expected open, advance, merge-base, release, resume or inspect}
case_name=${2:?Expected scenario name}
shift 2
case "$case_name" in
  core|legacy|bad-light|bad-heavy|router|readonly|tools|usage-failure|metadata|full|large|hosted-off|invalid-config|optout|config-error|oss-denied|oss-timeout|command|merge|burst|stale|overlap|cancel) ;;
  *) echo "Unknown test scenario $case_name" >&2; exit 2 ;;
esac
branch="test/330/$case_name/$instance"
base=$suite
case "$case_name" in
  optout|invalid-config|merge) base="$suite-$case_name-$instance" ;;
esac

git_push() {
  git push origin "$@"
}
fixture() {
  mkdir -p probe330
  cat > "probe330/$1.js" <<'FILE'
// GH330_SOURCE_6D455A
export const roundReceipt = amount => Math.ceil(amount)
export const cents = amount => roundReceipt(amount * 100)
FILE
}
commit() {
  git add -A
  git -c user.name='Reviewer 330 regression' -c user.email='reviewer330@example.invalid' commit -m "$1" >&2
}
case "$operation" in
  open)
    git clone --quiet --single-branch --branch "$suite" "$root" "$case_name"
    git -C "$case_name" remote set-url origin "$root_remote"
    cd "$case_name"
    if [[ "$base" != "$suite" ]]; then
      git switch -c "$base" >&2
      case "$case_name" in
        optout) printf 'run_record: off\n' > .ai-reviewer.yml; commit 'test: disable recording on target branch' ;;
        invalid-config) printf 'run_record: full\n' > .ai-reviewer.yml; commit 'test: invalid recording setting on target branch' ;;
      esac
      git_push "HEAD:refs/heads/$base" >&2
    fi
    git switch -c "$branch" >&2
    if [[ "$case_name" == burst ]]; then fixture h1; else fixture review; fi
    case "$case_name" in
      core)
        mkdir -p probe330/__tests__
        printf '# Markdown filter probe\n' > probe330/note.md
        printf 'export const fixture = 1\n' > probe330/filter.test.ts
        cp probe330/filter.test.ts probe330/__tests__/filter.ts
        ;;
      readonly) fixture readonly; printf '// support line\n%.0s' {1..7} >> probe330/readonly.js ;;
      tools) fixture shell ;;
      metadata|full) fixture failure ;;
      optout) git rm .ai-reviewer.yml >&2 ;;
      large)
        node --input-type=module <<'JS'
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
for (let index = 1; index <= 4; index++) {
  const lines = Array.from({ length: 390 }, () => randomBytes(800).toString('base64'))
  writeFileSync('probe330/pad-' + index + '.js',
    '// Synthetic receipt payloads\nexport const receipts = [\n' + lines.map(s => '  "' + s + '",').join('\n') + '\n]\n')
}
JS
        ;;
    esac
    title="GH330 $case_name"
    body="GH330_BODY_79D25E. Automated $reviewer_label release probe for CodesSentinels/ai-reviewer#330."
    if [[ "$case_name" == burst ]]; then title='GH330 H1'; fi
    if [[ "$case_name" == command || "$case_name" == stale ]]; then
      body+=$'\n\n<!-- codesentinel-review-state:start -->\nstate: paused\n<!-- codesentinel-review-state:end -->'
    fi
    commit 'test: add synthetic receipt probe'
    git_push "HEAD:refs/heads/$branch" >&2
    gh pr create -R "$repo" --head "$branch" --base "$base" --title "$title" --body "$body" | tee "$workspace/$case_name.pr"
    ;;
  advance)
    cd "$case_name"
    change=${1:?Expected fixture name or repeat}
    if [[ "$change" == repeat ]]; then
      ruby -pi -e 'gsub("Math.ceil(amount)", "Math.ceil(amount + 0.01)")' probe330/review.js
    else
      fixture "$change"
    fi
    if [[ "$case_name" == burst ]]; then
      gh pr edit "$(cat "$workspace/$case_name.pr")" --title "GH330 $change" >&2
    fi
    commit "test: advance probe with $change"
    git_push "HEAD:refs/heads/$branch"
    ;;
  merge-base)
    [[ "$case_name" == merge ]]
    cd "$case_name"
    git switch "$base"
    fixture foreign
    git add probe330/foreign.js
    git -c user.name='Target branch maintainer' -c user.email='target330@example.invalid' commit -m 'test: update target branch independently'
    git_push "HEAD:refs/heads/$base"
    git switch "$branch"
    git -c user.name='Reviewer 330 regression' -c user.email='reviewer330@example.invalid' merge --no-ff "$base" -m 'test: merge the updated target branch'
    fixture added
    commit 'test: append PR-only work after the merge'
    git_push "HEAD:refs/heads/$branch"
    ;;
  release)
    url=$(cat "$case_name.pr")
    body=$(gh pr view "$url" --json body --jq .body)
    gh pr edit "$url" --body "$body"$'\n\n<!-- gh330:release -->'
    ;;
  resume)
    url=$(cat "$case_name.pr")
    gh pr edit "$url" --body 'GH330_BODY_79D25E. Resume automated review for the newer HEAD.'
    ;;
  inspect)
    url=$(cat "$case_name.pr")
    number=${url##*/}
    gh pr view "$url" --json headRefOid,baseRefOid,author,body,url
    gh api "repos/$repo/issues/$number/comments" --jq '.[] | {id, author: .user.login, updated_at, in_progress: (.body | contains("in-progress-start")), reviewed: ([.body | match("commit-ids-reviewed-start -->([\\s\\S]*?)<!-- ai-reviewer:github:commit-ids-reviewed-end").captures[0].string | scan("[a-f0-9]{40}")])}'
    gh api "repos/$repo/pulls/$number/comments" --jq '.[] | {id, path, author: .user.login, created_at}'
    ;;
  *) echo "Unknown operation $operation" >&2; exit 2 ;;
esac
