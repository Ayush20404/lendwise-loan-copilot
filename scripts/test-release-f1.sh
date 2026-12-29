#!/usr/bin/env bash
# Run on Linux with Bash and jq. No sign-in, network or cloud resources.
set -euo pipefail
command -v jq >/dev/null
export STUDENT_SUBSCRIPTION=00000000-0000-0000-0000-000000000001
export STUDENT_QUOTA=AzureForStudents_2018-01-01
export GROUP_NAME=rg-lendwise-portfolio APP_NAME=lendwise-ayush20404
export GITHUB_REPOSITORY=Ayush20404/lendwise-loan-copilot
export REVISION=1111111111111111111111111111111111111111
export prior=2222222222222222222222222222222222222222
export image="DOCKER|ghcr.io/${GITHUB_REPOSITORY,,}"
export plan="/subscriptions/$STUDENT_SUBSCRIPTION/resourceGroups/$GROUP_NAME/providers/Microsoft.Web/serverfarms/$APP_NAME-free"
changes=$(mktemp)
export changes
trap 'rm -f "$changes"' EXIT

docker() { [[ "$1 $2" == "manifest inspect" ]]; }
sleep() { :; }
node() {
  [[ "$1" == scripts/verify-portfolio.mjs && "$2" == "$REVISION" && "$scenario" != smoke-failed ]]
}
curl() {
  local version
  version=$(tail -1 "$changes")
  if [[ "$scenario" == wrong-release && "$version" == "$REVISION" ]]; then
    version=unknown
  fi
  jq -nc --arg version "${version:-$prior}" '{status:"ready",release:$version}'
}
az() {
  case "$*" in
    "account set --subscription $STUDENT_SUBSCRIPTION") return 0 ;;
    "rest --method patch "*)
      local value
      value=$(jq -er '.properties.linuxFxVersion' <<< "${!#}") || return 2
      [[ "$value" == "$image:"* ]] || return 2
      echo "${value##*:}" >> "$changes"
      ;;
    *"/config/web?"*) echo "$image:$prior" ;;
    *"/serverfarms/"*) if [[ "$scenario" == paid-plan ]]; then echo B1; else echo F1; fi ;;
    *"/sites/"*)
      jq -nc --arg plan "$plan" --arg host "$APP_NAME.azurewebsites.net" \
        '{plan:$plan,https:true,host:$host,tag:"loan-copilot"}'
      ;;
    *"/subscriptions/$STUDENT_SUBSCRIPTION?"*)
      local limit=On
      if [[ "$scenario" == no-cap ]]; then limit=Off; fi
      jq -nc --arg cap "$limit" --arg quota "$STUDENT_QUOTA" \
        '{state:"Enabled",subscriptionPolicies:{spendingLimit:$cap,quotaId:$quota}}'
      ;;
    *) return 2 ;;
  esac
}
export -f az docker sleep node curl

exercise() {
  export scenario="$1"
  local status=0 output
  : > "$changes"
  output=$(bash deploy/release-f1.sh 2>&1) || status=$?
  if [[ "$status" != "$2" || "$(cat "$changes")" != "$3" || "$output" != *"$4"* ]]; then
    printf 'Unexpected result for %s (exit %s)\n%s\n' "$scenario" "$status" "$output" >&2
    exit 1
  fi
  echo "PASS $scenario"
}
exercise no-cap 1 "" "spending cap"
exercise paid-plan 1 "" ""
exercise healthy 0 "$REVISION" "Live at"
exercise wrong-release 1 "$REVISION"$'\n'"$prior" "previous release is ready again"
exercise smoke-failed 1 "$REVISION"$'\n'"$prior" "previous release is ready again"
REVISION="$prior" exercise same-release 0 "" "Live at"
