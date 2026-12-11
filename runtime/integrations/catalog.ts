export interface IntegrationCatalogConfig {
  cvccHomeConfigured?: boolean;
  formalHomeConfigured?: boolean;
  localRunnerConfigured?: boolean;
}

export interface IntegrationCatalog {
  schemaVersion: "nexus.integrations/v1";
  product: {
    workbench: { editor: boolean; notebookAuthoring: boolean; workflowVisualization: boolean };
    terminal: { available: boolean; executionEnabled: boolean; reason: string };
    jupyter: { authoringEnabled: boolean; executionEnabled: boolean; reason: string };
  };
  localRunner: {
    configured: boolean;
    authenticated: boolean;
    executionEnabled: boolean;
    reason: string;
  };
  formalVerification: {
    adapterContract: boolean;
    source: string;
    sourceLicense: string;
    configured: boolean;
    executionEnabled: boolean;
    tools: string[];
    evidenceOrigin: "LOCAL_RUNNER";
    attestedByDefault: false;
    reason: string;
  };
  googleQCVCC: {
    adapterContract: boolean;
    source: string;
    sourceLicense: string;
    configured: boolean;
    executionEnabled: boolean;
    operations: string[];
    reason: string;
  };
  csg: {
    provenanceRole: string;
    verifierConfigured: boolean;
    verificationEnabled: boolean;
    reason: string;
  };
}

/**
 * Reports product and adapter capabilities without inferring connectivity.
 * Environment configuration is not evidence that a runner is online or trusted.
 */
export function buildIntegrationCatalog(
  config: IntegrationCatalogConfig = {}
): IntegrationCatalog {
  return {
    schemaVersion: "nexus.integrations/v1",
    product: {
      workbench: {
        editor: true,
        notebookAuthoring: true,
        workflowVisualization: true
      },
      terminal: {
        available: true,
        executionEnabled: false,
        reason: "La interfaz está disponible; la ejecución requiere un Local Runner aislado y autenticado."
      },
      jupyter: {
        authoringEnabled: true,
        executionEnabled: false,
        reason: "Se pueden preparar y exportar notebooks; el kernel sólo se habilita a través de un Local Runner."
      }
    },
    localRunner: {
      configured: Boolean(config.localRunnerConfigured),
      authenticated: false,
      executionEnabled: false,
      reason: "La configuración por sí sola no demuestra una sesión autenticada ni un aislamiento de ejecución."
    },
    formalVerification: {
      adapterContract: true,
      source: "dcpracmatic-prog/verificacion_formal",
      sourceLicense: "AGPL-3.0",
      configured: Boolean(config.formalHomeConfigured),
      executionEnabled: false,
      tools: ["finite-domain exhaustive", "Z3", "CBMC"],
      evidenceOrigin: "LOCAL_RUNNER",
      attestedByDefault: false,
      reason: "El adaptador local produce resultados sin atestación. La ejecución integrada con Validation Core exige runner autenticado, hash del artefacto y verificación CSG del lado servidor."
    },
    googleQCVCC: {
      adapterContract: true,
      source: "dcpracmatic-prog/Google-Q-cvcc",
      sourceLicense: "Apache-2.0",
      configured: Boolean(config.cvccHomeConfigured),
      executionEnabled: false,
      operations: [
        "evaluate_candidate",
        "apply_morph_tunnel",
        "decode_json_config",
        "check_integrity",
        "promotion_gate",
        "run_orchestrator",
        "run_vqcc_chain",
        "validate_submission"
      ],
      reason: "El adaptador sólo se ejecuta en el entorno local del runner. No se expone como endpoint de ejecución en el servidor web."
    },
    csg: {
      provenanceRole: "Autoría, integridad y procedencia del trabajo; no valida corrección matemática.",
      verifierConfigured: false,
      verificationEnabled: false,
      reason: "Pendiente conectar el verificador CSG persistente y su formato real de manifiesto y claves."
    }
  };
}
