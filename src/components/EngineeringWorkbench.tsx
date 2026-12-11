import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Code2,
  Download,
  FileCode2,
  GitBranch,
  Layers3,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Workflow
} from "lucide-react";

interface WorkbenchResource {
  id: string;
  name: string;
  type: string;
  description?: string;
  content?: string;
  format?: "markdown" | "json" | "text" | "code";
  createdAt?: string;
  updatedAt?: string;
}

interface Props {
  resources: WorkbenchResource[];
  onUpsertResource: (resource: WorkbenchResource) => void;
}

type Pane = "editor" | "notebook" | "workflow" | "integrations" | "terminal";
type Cell = { id: string; type: "code" | "markdown"; source: string };
type CapabilityCatalog = {
  schemaVersion: string;
  product: {
    terminal: { available: boolean; executionEnabled: boolean; reason: string };
    jupyter: { authoringEnabled: boolean; executionEnabled: boolean; reason: string };
  };
  localRunner: { configured: boolean; authenticated: boolean; executionEnabled: boolean; reason: string };
  formalVerification: { adapterContract: boolean; configured: boolean; executionEnabled: boolean; tools: string[]; reason: string };
  googleQCVCC: { adapterContract: boolean; configured: boolean; executionEnabled: boolean; operations: string[]; reason: string };
  csg: { verifierConfigured: boolean; verificationEnabled: boolean; reason: string };
};

const STAGES = [
  { id: "understand", name: "Comprender", detail: "Intención y restricciones" },
  { id: "plan", name: "Planificar", detail: "Tareas, dependencias y criterios" },
  { id: "implement", name: "Implementar", detail: "Cambios sobre el workspace" },
  { id: "execute", name: "Ejecutar", detail: "Local Runner o worker aislado" },
  { id: "observe", name: "Observar", detail: "Logs, métricas y artefactos" },
  { id: "validate", name: "Validar", detail: "Pruebas, solvers y comparación" },
  { id: "repair", name: "Corregir", detail: "Parche propuesto por IA" },
  { id: "attest", name: "Atestar", detail: "Procedencia e integridad CSG" },
  { id: "promote", name: "Promover", detail: "Exit Gate y decisión humana" }
];

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function newCell(): Cell {
  return { id: `cell-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, type: "code", source: "" };
}

export const EngineeringWorkbench: React.FC<Props> = ({ resources, onUpsertResource }) => {
  const [pane, setPane] = useState<Pane>("editor");
  const [selectedId, setSelectedId] = useState(resources.find(r => r.content != null)?.id || "");
  const [draft, setDraft] = useState("");
  const [newName, setNewName] = useState("experiment.py");
  const [cells, setCells] = useState<Cell[]>([{ id: "cell-1", type: "code", source: "" }]);
  const [catalog, setCatalog] = useState<CapabilityCatalog | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogError, setCatalogError] = useState("");

  const selected = useMemo(
    () => resources.find(resource => resource.id === selectedId) || null,
    [resources, selectedId]
  );

  useEffect(() => {
    if (!selectedId && resources.length) {
      const first = resources.find(resource => resource.content != null) || resources[0];
      setSelectedId(first.id);
      setDraft(first.content || "");
    }
  }, [resources, selectedId]);

  useEffect(() => {
    setDraft(selected?.content || "");
  }, [selectedId]); // Load only when the selected artifact changes.

  const refreshCapabilities = async () => {
    setLoadingCatalog(true);
    setCatalogError("");
    try {
      const response = await fetch("/api/integrations/capabilities");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      setCatalog(data as CapabilityCatalog);
    } catch (error) {
      setCatalogError(error instanceof Error ? error.message : "No fue posible consultar las capacidades.");
    } finally {
      setLoadingCatalog(false);
    }
  };

  useEffect(() => {
    void refreshCapabilities();
  }, []);

  const createWorkspaceFile = () => {
    const name = newName.trim();
    if (!name || name.includes("/") || name.includes("\\") || resources.some(resource => resource.name === name)) return;
    const resource: WorkbenchResource = {
      id: `wb-${Date.now()}`,
      name,
      type: "code",
      format: "code",
      content: "",
      description: "Archivo creado desde Engineering Workbench",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    onUpsertResource(resource);
    setSelectedId(resource.id);
    setDraft("");
  };

  const saveDraft = () => {
    if (!selected) return;
    onUpsertResource({
      ...selected,
      content: draft,
      format: selected.format || "code",
      updatedAt: new Date().toISOString()
    });
  };

  const exportNotebook = () => {
    const notebook = {
      cells: cells.map(cell => ({
        cell_type: cell.type,
        execution_count: null,
        metadata: {},
        outputs: [],
        source: cell.source.split("\n").flatMap((line, index, lines) =>
          index < lines.length - 1 ? [line + "\n"] : [line]
        )
      })),
      metadata: {
        kernelspec: { display_name: "Python 3", language: "python", name: "python3" },
        language_info: { name: "python" }
      },
      nbformat: 4,
      nbformat_minor: 5
    };
    downloadJson("nexus-workbench.ipynb", notebook);
  };

  const tabs: Array<{ id: Pane; label: string; icon: React.ReactNode }> = [
    { id: "editor", label: "Archivos", icon: <FileCode2 className="w-4 h-4" /> },
    { id: "notebook", label: "Jupyter", icon: <BookOpen className="w-4 h-4" /> },
    { id: "workflow", label: "Workflow", icon: <Workflow className="w-4 h-4" /> },
    { id: "integrations", label: "Integraciones", icon: <Layers3 className="w-4 h-4" /> },
    { id: "terminal", label: "Terminal", icon: <Terminal className="w-4 h-4" /> }
  ];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-lg">Engineering Workbench</h2>
            <p className="text-xs text-slate-500 mt-1">
              Editor, autoría de notebooks, workflow y adaptadores de validación bajo el gobierno de NEXUS.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600">
            <ShieldCheck className="w-4 h-4" /> Ejecución gobernada
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setPane(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap ${pane === tab.id ? "bg-slate-900 border-slate-900 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              {tab.icon}{tab.label}
            </button>
          ))}
        </div>
      </section>

      {pane === "editor" && (
        <div className="grid xl:grid-cols-[260px_1fr] gap-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Workspace</h3>
              <span className="font-mono text-[10px] text-slate-400">{resources.length} recursos</span>
            </div>
            <div className="flex gap-2">
              <input value={newName} onChange={event => setNewName(event.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2 py-2 text-xs" aria-label="Nombre del nuevo archivo" />
              <button onClick={createWorkspaceFile} className="rounded-lg bg-slate-900 p-2 text-white" title="Crear archivo">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1 max-h-[460px] overflow-auto">
              {resources.map(resource => (
                <button
                  key={resource.id}
                  onClick={() => setSelectedId(resource.id)}
                  className={`w-full rounded-lg p-2 text-left text-xs ${selectedId === resource.id ? "bg-slate-100 text-slate-950" : "text-slate-600 hover:bg-slate-50"}`}
                >
                  <span className="flex items-center gap-2 truncate"><Code2 className="w-3.5 h-3.5 shrink-0" />{resource.name}</span>
                  <span className="block mt-1 text-[10px] text-slate-400">{resource.format || resource.type}</span>
                </button>
              ))}
              {resources.length === 0 && <p className="text-xs text-slate-400 py-4 text-center">Crea o importa un recurso para empezar.</p>}
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm">{selected?.name || "Sin archivo seleccionado"}</h3>
                <p className="text-[10px] text-slate-400">Edición local en el almacén de recursos NEXUS</p>
              </div>
              <button onClick={saveDraft} disabled={!selected} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40">Guardar</button>
            </div>
            <textarea
              value={draft}
              onChange={event => setDraft(event.target.value)}
              disabled={!selected}
              rows={24}
              spellCheck={false}
              className="w-full rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-6 text-slate-100 disabled:opacity-40"
              placeholder="Selecciona un recurso o crea un archivo…"
            />
          </section>
        </div>
      )}

      {pane === "notebook" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm">Notebook authoring</h3>
              <p className="text-xs text-slate-500">Construye y exporta un .ipynb reproducible. La ejecución permanece deshabilitada hasta conectar el runner.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setCells(previous => [...previous, { ...newCell(), id: `cell-${previous.length + 1}` }])} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold">Añadir celda</button>
              <button onClick={exportNotebook} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white"><Download className="w-3.5 h-3.5" /> Exportar .ipynb</button>
            </div>
          </div>
          {cells.map((cell, index) => (
            <div key={cell.id} className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="flex items-center justify-between bg-slate-50 px-3 py-2">
                <span className="font-mono text-[10px] text-slate-500">In [{index + 1}]</span>
                <select value={cell.type} onChange={event => setCells(previous => previous.map(item => item.id === cell.id ? { ...item, type: event.target.value as Cell["type"] } : item))} className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px]">
                  <option value="code">Código Python</option>
                  <option value="markdown">Markdown</option>
                </select>
              </div>
              <textarea
                value={cell.source}
                onChange={event => setCells(previous => previous.map(item => item.id === cell.id ? { ...item, source: event.target.value } : item))}
                rows={Math.max(3, Math.min(12, cell.source.split("\n").length + 1))}
                spellCheck={false}
                className="w-full resize-y bg-slate-950 p-3 font-mono text-xs text-slate-100"
                placeholder={cell.type === "code" ? "print('NEXUS')" : "# Notas del experimento"}
              />
            </div>
          ))}
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            El notebook se puede preparar y exportar. No se ejecuta código dentro del proceso web ni se expone un kernel público.
          </div>
        </section>
      )}

      {pane === "workflow" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h3 className="font-bold text-sm">Pipeline de ingeniería</h3>
            <p className="text-xs text-slate-500 mt-1">Secuencia lógica del ciclo de trabajo; los nodos todavía no representan jobs en ejecución.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {STAGES.map((stage, index) => (
              <div key={stage.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 font-mono text-xs">{index + 1}</span>
                  <strong className="text-sm">{stage.name}</strong>
                </div>
                <p className="mt-2 text-xs text-slate-500">{stage.detail}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-[10px] text-slate-400"><CheckCircle2 className="w-3 h-3" /> Definido · pendiente de orquestación</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {pane === "terminal" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2"><Terminal className="w-4 h-4" /><h3 className="font-bold text-sm">Terminal gobernada</h3></div>
          <pre className="rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-200">NEXUS Local Runner · awaiting authenticated connection</pre>
          <div className="flex gap-2">
            <input disabled value="python -m pytest" className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-400" />
            <button disabled className="rounded-lg bg-slate-300 px-4 py-2 text-xs font-semibold text-slate-500">Ejecutar</button>
          </div>
          <p className="text-xs text-slate-500">{catalog?.localRunner.reason || "La terminal requiere un runner autenticado; no se ejecutan comandos desde el servidor web."}</p>
        </section>
      )}

      {pane === "integrations" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm">Capacidades y adaptadores</h3>
              <p className="text-xs text-slate-500 mt-1">Variables declaradas en el servidor no demuestran que el Local Runner tenga el mismo entorno, esté conectado o esté autenticado.</p>
            </div>
            <button onClick={() => void refreshCapabilities()} disabled={loadingCatalog} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40" title="Actualizar capacidades"><RefreshCw className="w-4 h-4" /></button>
          </div>
          {catalogError && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{catalogError}</p>}
          {loadingCatalog && <p className="text-xs text-slate-500">Consultando capacidades…</p>}
          <div className="grid md:grid-cols-2 gap-3">
            <CapabilityCard title="Local Runner" configured={catalog?.localRunner.configured || false} enabled={catalog?.localRunner.executionEnabled || false} detail={catalog?.localRunner.reason || "Sin información del servidor."} />
            <CapabilityCard title="Verificación formal" configured={catalog?.formalVerification.configured || false} enabled={catalog?.formalVerification.executionEnabled || false} detail={catalog?.formalVerification.reason || "Sin información del servidor."} />
            <CapabilityCard title="Google-Q CVCC / AUTO_MVP" configured={catalog?.googleQCVCC.configured || false} enabled={catalog?.googleQCVCC.executionEnabled || false} detail={catalog?.googleQCVCC.reason || "Sin información del servidor."} />
            <CapabilityCard title="CSG" configured={catalog?.csg.verifierConfigured || false} enabled={catalog?.csg.verificationEnabled || false} detail={catalog?.csg.reason || "Sin información del servidor."} />
          </div>
          {catalog && (
            <div className="rounded-xl bg-slate-50 p-3 text-[10px] text-slate-500">
              Protocolo {catalog.schemaVersion} · Operaciones CVCC: {catalog.googleQCVCC.operations.join(", ")} · Herramientas formales: {catalog.formalVerification.tools.join(", ")}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

const CapabilityCard: React.FC<{
  title: string;
  configured: boolean;
  enabled: boolean;
  detail: string;
}> = ({ title, configured, enabled, detail }) => (
  <div className="rounded-xl border border-slate-200 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong className="text-sm">{title}</strong>
      <span className={`rounded-md px-2 py-1 text-[10px] font-bold ${enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
        {enabled ? "EJECUCIÓN ACTIVA" : configured ? "DECLARADO · SIN CONEXIÓN" : "PENDIENTE"}
      </span>
    </div>
    <p className="mt-2 text-xs leading-relaxed text-slate-500">{detail}</p>
  </div>
);
