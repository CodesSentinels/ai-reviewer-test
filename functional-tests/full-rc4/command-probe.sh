#!/usr/bin/env bash
set -euo pipefail

platform=${1:?usage: command-probe.sh github OWNER/REPO PR or gitlab PROJECT_ID MR}
project=${2:?provide the test repository or project ID}
change=${3:?provide the number of an isolated test PR or MR}
selection=${4:-all}
case "$selection" in
  all|FT-119|FT-124|FT-125|FT-126|FT-127) ;;
  *) printf 'Unknown case %s\n' "$selection" >&2; exit 2 ;;
esac

post() {
  local case_id=$1
  local command=$2
  local id
  if [[ $selection != all && $selection != "$case_id" ]]; then
    return
  fi
  case "$platform" in
    github)
      id=$(gh api -X POST "repos/$project/issues/$change/comments" -f "body=$command" --jq .id)
      ;;
    gitlab)
      id=$(glab api --hostname gitlab.com -X POST "projects/$project/merge_requests/$change/notes" \
        -f "body=$command" | jq -er .id)
      ;;
    *)
      printf 'Unsupported platform %s\n' "$platform" >&2
      return 2
      ;;
  esac
  printf '%s\t%s\n' "$case_id" "$id"
}

printf -v long_line '%513s' ''
printf -v long_argument '%129s' ''
args=$(printf ' a%.0s' {1..17})
post FT-119 '@ai-reviewer unlistedcommand'
post FT-124 "@ai-reviewer ${long_line// /x}"
post FT-125 "@ai-reviewer help$args"
post FT-126 "@ai-reviewer help ${long_argument// /x}"
post FT-127 '@ai-reviewer help fixture|label'
