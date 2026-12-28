#!/usr/bin/env bash
set -euo pipefail
: "${STUDENT_SUBSCRIPTION:?}" "${STUDENT_QUOTA:?}" "${APP_NAME:?}" "${GROUP_NAME:?}" "${GITHUB_REPOSITORY:?}" "${REVISION:?}"
[[ "$STUDENT_SUBSCRIPTION" =~ ^[0-9a-fA-F-]{36}$ && "$STUDENT_QUOTA" == "AzureForStudents_2018-01-01" ]]
[[ "$GROUP_NAME" == "rg-lendwise-portfolio" && "$APP_NAME" == "lendwise-ayush20404" ]]
[[ "${GITHUB_REPOSITORY,,}" == "ayush20404/lendwise-loan-copilot" ]]
[[ "$APP_NAME" =~ ^[a-zA-Z0-9-]+$ && "$REVISION" =~ ^[a-f0-9]{40}$ ]]
prefix="ghcr.io/${GITHUB_REPOSITORY,,}"
docker manifest inspect "$prefix:$REVISION" >/dev/null
az account set --subscription "$STUDENT_SUBSCRIPTION"
subscription=$(az rest --method get --url "https://management.azure.com/subscriptions/$STUDENT_SUBSCRIPTION?api-version=2022-12-01")
jq -e --arg quota "$STUDENT_QUOTA" '
  .state == "Enabled" and .subscriptionPolicies.spendingLimit == "On"
  and .subscriptionPolicies.quotaId == $quota' <<< "$subscription" >/dev/null || {
  echo "Subscription or spending cap does not match the verified student offer." >&2
  exit 1
}
arm="https://management.azure.com"
group="/subscriptions/$STUDENT_SUBSCRIPTION/resourceGroups/$GROUP_NAME"
site="$arm$group/providers/Microsoft.Web/sites/$APP_NAME"
api="api-version=2024-11-01"
metadata=$(az rest --method get --url "$site?$api" --query '{plan:properties.serverFarmId,https:properties.httpsOnly,host:properties.defaultHostName,tag:tags.project}' -o json)
jq -e '.https == true and .tag == "loan-copilot" and (.host | endswith(".azurewebsites.net"))' <<< "$metadata" >/dev/null
plan=$(jq -r .plan <<< "$metadata")
[[ "${plan,,}" == "${group,,}/providers/microsoft.web/serverfarms/$APP_NAME-free" ]]
[[ "$(az rest --method get --url "$arm$plan?$api" --query sku.name -o tsv)" == "F1" ]]
host=$(jq -r .host <<< "$metadata")
[[ "$host" == "$APP_NAME.azurewebsites.net" ]]
config="$site/config/web?$api"
previous=$(az rest --method get --url "$config" --query properties.linuxFxVersion -o tsv)
[[ "$previous" == "DOCKER|$prefix:"* && "${previous##*:}" =~ ^[a-f0-9]{40}$ ]]
deploy() {
  # Update the image only. The release identity needs no access to list app secrets.
  az rest --method patch --url "$config" --output none \
    --body "$(jq -nc --arg image "DOCKER|$1" '{properties:{linuxFxVersion:$image}}')"
}
wait_for_release() {
  for attempt in {1..16}; do
    if curl -fsS --max-time 12 "https://$host/api/ready" | jq -e --arg version "$1" '.status == "ready" and .release == $version' >/dev/null; then
      return 0
    fi
    sleep 10
  done
  return 1
}
if [[ "$previous" != "DOCKER|$prefix:$REVISION" ]]; then
  deploy "$prefix:$REVISION"
fi
if wait_for_release "$REVISION" && node scripts/verify-portfolio.mjs "$REVISION"; then
  echo "Live at https://$host/login"
  exit 0
fi
if [[ "$previous" != "DOCKER|$prefix:$REVISION" ]]; then
  deploy "${previous#DOCKER|}"
  if wait_for_release "${previous##*:}"; then
    echo "The previous release is ready again." >&2
  else
    echo "Rollback could not be verified. Check the Azure site." >&2
  fi
fi
exit 1
