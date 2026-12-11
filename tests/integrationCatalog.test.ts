import { buildIntegrationCatalog } from "../runtime/integrations";

const defaults = buildIntegrationCatalog();
if (defaults.schemaVersion !== "nexus.integrations/v1") {
  throw new Error("Integration catalog protocol must be versioned.");
}
if (defaults.product.terminal.executionEnabled || defaults.product.jupyter.executionEnabled) {
  throw new Error("Web process must not expose terminal or notebook execution.");
}
if (defaults.localRunner.executionEnabled || defaults.localRunner.authenticated) {
  throw new Error("A missing runner must never be inferred as authenticated or executable.");
}
if (defaults.formalVerification.executionEnabled || defaults.formalVerification.attestedByDefault) {
  throw new Error("Formal adapter output must not be treated as server-attested evidence.");
}
if (defaults.googleQCVCC.executionEnabled) {
  throw new Error("CVCC execution must remain disabled until routed through a trusted runner.");
}
if (defaults.csg.verificationEnabled) {
  throw new Error("CSG verification must remain disabled until its verifier is connected.");
}

const configured = buildIntegrationCatalog({
  cvccHomeConfigured: true,
  formalHomeConfigured: true,
  localRunnerConfigured: true
});
if (!configured.googleQCVCC.configured || !configured.formalVerification.configured) {
  throw new Error("Configured integration roots should be reported.");
}
if (configured.localRunner.executionEnabled || configured.localRunner.authenticated) {
  throw new Error("Presence of configuration must not imply an authenticated runner.");
}

console.log(JSON.stringify({
  schemaVersion: defaults.schemaVersion,
  workbench: defaults.product.workbench,
  terminalExecution: defaults.product.terminal.executionEnabled,
  formalExecution: defaults.formalVerification.executionEnabled,
  cvccExecution: defaults.googleQCVCC.executionEnabled,
  configDoesNotImplyTrust: true
}));
