#!/usr/bin/env bash
set -euo pipefail
: "${STUDENT_SUBSCRIPTION:?}" "${STUDENT_QUOTA:?}" "${APP_NAME:?}" "${GROUP_NAME:?}" "${GITHUB_REPOSITORY:?}" "${REVISION:?}"
[[ "$STUDENT_SUBSCRIPTION" =~ ^[0-9a-fA-F-]{36}$ ]]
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
site=(--resource-group "$GROUP_NAME" --name "$APP_NAME")
metadata=$(az webapp show "${site[@]}" --query '{plan:serverFarmId,https:httpsOnly,host:defaultHostName,tag:tags.project}' -o json)
jq -e '.https == true and .tag == "loan-copilot" and (.host | endswith(".azurewebsites.net"))' <<< "$metadata" >/dev/null
plan=$(jq -r .plan <<< "$metadata")
[[ "${plan,,}" == "/subscriptions/${STUDENT_SUBSCRIPTION,,}/"* ]]
[[ "$(az appservice plan show --ids "$plan" --query sku.name -o tsv)" == "F1" ]]
host=$(jq -r .host <<< "$metadata")
previous=$(az webapp config show "${site[@]}" --query linuxFxVersion -o tsv)
deploy() {
  az webapp config container set "${site[@]}" --container-image-name "$1" --container-registry-url https://ghcr.io --output none
}
deploy "$prefix:$REVISION"
for attempt in {1..20}; do
  if curl -fsS --max-time 12 "https://$host/api/ready" | jq -e --arg version "$REVISION" '.status == "ready" and .release == $version' >/dev/null; then
    echo "Live at https://$host/login"
    exit 0
  fi
  sleep 10
done
if [[ "$previous" == "DOCKER|$prefix:"* ]]; then
  deploy "${previous#DOCKER|}"
  echo "Requested rollback to the previous image." >&2
fi
exit 1
