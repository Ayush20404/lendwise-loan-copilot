// Attach to the Login flow. Set LOAN_CLIENT_ID in this Action's secrets.
exports.onExecutePostLogin = async (event, api) => {
  if (event.client.client_id !== event.secrets.LOAN_CLIENT_ID) return;
  const roles = (event.authorization?.roles ?? []).filter(
    role => role === "reviewer" || role === "auditor"
  );
  if (roles.length !== 1) {
    api.access.deny("Ask the workspace owner to assign exactly one Loan Copilot role.");
    return;
  }
  api.idToken.setCustomClaim("https://loan-copilot.example.com/roles", roles);
};
