#!/usr/bin/env bash
# Applies the GitHub settings of this repo:  bash .github/repo-settings/apply.sh
# Needs gh, logged in as the owner. Safe to run again: it updates what is there.
#
# Argo CD keeps my cluster in line with Git, but nothing does that for GitHub's own settings.
# So they are files here, reviewed in a pull request like everything else, and this script applies them.
#
#   repository.json    description, only rebase merges, delete merged branches, block pushes with secrets in them
#   ruleset-main.json  main only changes through a pull request, and only when the checks are green
set -euo pipefail
cd "$(dirname "$0")"

REPO="VictorS-UCLL/vic-cv-site"
RULESET="protect-main" # the name in ruleset-main.json, to find it on GitHub

read -rp "Apply these settings to $REPO? [y/N] " answer
[[ "$answer" == "y" ]] || exit 1

gh api -X PATCH "repos/$REPO" --input repository.json --silent
echo "Repository: done"

# Dependabot warns about packages with a known leak, and opens a pull request with the fix.
gh api -X PUT "repos/$REPO/vulnerability-alerts" --silent
gh api -X PUT "repos/$REPO/automated-security-fixes" --silent
echo "Dependabot security updates: done"

# Workflows may only read, unless they ask for more. Actions must be pinned to a full commit, because a tag can be moved.
# -F sends true or false, -f sends text.
gh api -X PUT "repos/$REPO/actions/permissions/workflow" --silent \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false
gh api -X PUT "repos/$REPO/actions/permissions" --silent \
  -F enabled=true -f allowed_actions=all -F sha_pinning_required=true
# Code from a stranger only runs after I have looked at it.
gh api -X PUT "repos/$REPO/actions/permissions/fork-pr-contributor-approval" --silent \
  -f approval_policy=all_external_contributors
echo "Actions: done"

# The token for Cloudflare is in this environment, and not a normal secret: then a workflow on another branch can't use it.
gh api -X PUT "repos/$REPO/environments/cloudflare" --silent \
  -F "deployment_branch_policy[protected_branches]=false" -F "deployment_branch_policy[custom_branch_policies]=true"
branches="repos/$REPO/environments/cloudflare/deployment-branch-policies"
if [[ -z "$(gh api "$branches" --jq '.branch_policies[] | select(.name == "main") | .name')" ]]; then
  gh api -X POST "$branches" --silent -f name=main
fi
echo "Environment for Cloudflare: done"

# Update the ruleset if it exists, or else create it.
id=$(gh api "repos/$REPO/rulesets" --jq ".[] | select(.name == \"$RULESET\") | .id")
if [[ -n "$id" ]]; then
  gh api -X PUT "repos/$REPO/rulesets/$id" --input ruleset-main.json --silent
else
  gh api -X POST "repos/$REPO/rulesets" --input ruleset-main.json --silent
fi
echo "Protection of main: done"
