"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addEdge, applyEdgeChanges, applyNodeChanges, Background, BackgroundVariant, Controls,
  Handle, MarkerType, MiniMap, Position, ReactFlow, ReactFlowProvider, useReactFlow,
  type Connection, type Edge, type EdgeChange, type Node, type NodeChange, type NodeProps,
} from "@xyflow/react";
import {
  ArrowLeft, Bot, Check, CircleHelp, Clock3, Copy, GitBranch, Hand, MessageSquareText,
  MousePointer2, Play, Plus, Save, Send, Settings2, ShieldAlert, Trash2, Workflow, X,
  CalendarDays, UserRound, Tag, StickyNote, UsersRound, Bell,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DOMAIN_EVENT_TYPES } from "@/lib/automation/events/event-types";
import { validateWorkflowDefinition, type WorkflowDefinition, type WorkflowNode } from "@/lib/automation/schemas/workflow.schema";
import { ConditionBuilder } from "@/components/automation/condition-builder";
import type { ConditionExpression } from "@/lib/automation/conditions";

type CanvasData = { kind: WorkflowNode["kind"]; label: string; config: Record<string, unknown> };
type CanvasNode = Node<CanvasData>;
type WorkflowVersion = { id: string; version: number; publishedAt: string };
type Simulation = { simulated: true; triggered: boolean; reply: string | null; steps: Array<{ nodeId: string; label: string; kind: string; status: string; detail: string }>; knowledgeSources: Array<{ id: string; title: string; sourceType: string; score?: number }> };
type InitialWorkflow = {
  id: string; name: string; description: string | null; status: "DRAFT" | "ACTIVE" | "DISABLED";
  priority: number; activeVersion: number | null; updatedAt?: string; definition: unknown; versions: WorkflowVersion[];
};
type PendingConfirmation = { kind: "delete-node"; nodeId: string } | { kind: "delete-edge"; edgeIds: string[] } | { kind: "publish" };

const labels: Record<WorkflowNode["kind"], string> = {
  "trigger.incoming_message": "Incoming message",
  "trigger.domain_event": "Business event",
  "condition.keyword": "Message contains",
  "condition.conversation_state": "Conversation or record state",
  "condition.contact_has_tag": "Contact has tag",
  "condition.expression": "AND / OR conditions",
  "ai.reply": "AI business reply",
  "whatsapp.send_text": "Send a text reply",
  "whatsapp.send_template": "Send approved template",
  "crm.capture_lead": "Capture or update lead",
  "crm.update_lead": "Update lead",
  "crm.add_contact_tag": "Add contact tag",
  "crm.remove_contact_tag": "Remove contact tag",
  "booking.create_request": "Create booking request",
  "booking.update_request": "Update booking request",
  "conversation.handover": "Hand over to a person",
  "conversation.internal_note": "Add private team note",
  "conversation.assign_agent": "Assign to agent",
  "conversation.notify_team": "Notify team",
  "conversation.pause_ai": "Pause AI replies",
  "conversation.end": "End workflow",
};
const icons: Record<WorkflowNode["kind"], typeof Bot> = {
  "trigger.incoming_message": MessageSquareText,
  "trigger.domain_event": Workflow,
  "condition.keyword": GitBranch,
  "condition.conversation_state": GitBranch,
  "condition.contact_has_tag": GitBranch,
  "condition.expression": GitBranch,
  "ai.reply": Bot,
  "whatsapp.send_text": Send,
  "whatsapp.send_template": Send,
  "crm.capture_lead": UserRound,
  "crm.update_lead": UserRound,
  "crm.add_contact_tag": Tag,
  "crm.remove_contact_tag": Tag,
  "booking.create_request": CalendarDays,
  "booking.update_request": CalendarDays,
  "conversation.handover": Hand,
  "conversation.internal_note": StickyNote,
  "conversation.assign_agent": UsersRound,
  "conversation.notify_team": Bell,
  "conversation.pause_ai": ShieldAlert,
  "conversation.end": Check,
};

function WorkflowCard({ data, selected }: NodeProps<CanvasNode>) {
  const Icon = icons[data.kind];
  const isCondition = data.kind.startsWith("condition.");
  return <div className={`automation-node ${selected ? "automation-node-selected" : ""} ${data.kind === "conversation.handover" ? "automation-node-handover" : ""}`}>
    {data.kind !== "trigger.incoming_message" && <Handle type="target" position={Position.Left} aria-label={`Connect to ${data.label}`} className="automation-handle" />}
    <div className="flex items-center gap-3">
      <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${data.kind === "conversation.handover" ? "bg-[#fff0ed] text-[#bd4d3c]" : data.kind.startsWith("trigger") ? "bg-[#e4f4eb] text-[#16804b]" : "bg-[#edf1f6] text-[#3e5d78]"}`}><Icon className="size-4" /></span>
      <div className="min-w-0"><div className="text-[13px] font-semibold text-[#182430]">{data.label}</div><div className="mt-0.5 text-[11px] text-[#6d7b86]">{data.kind.split(".")[0].replaceAll("_", " ")}</div></div>
    </div>
    {isCondition ? <>
      <div className="automation-branch-label automation-branch-true">true</div><div className="automation-branch-label automation-branch-false">false</div>
      <Handle id="true" type="source" position={Position.Right} aria-label={`Connect true path from ${data.label}`} className="automation-handle automation-branch-handle automation-branch-handle-true" />
      <Handle id="false" type="source" position={Position.Right} aria-label={`Connect false path from ${data.label}`} className="automation-handle automation-branch-handle automation-branch-handle-false" />
    </> : data.kind !== "conversation.end" ? <Handle type="source" position={Position.Right} aria-label={`Connect from ${data.label}`} className="automation-handle" /> : null}
  </div>;
}
const nodeTypes = { workflow: WorkflowCard };

function toCanvasNodes(definition: WorkflowDefinition): CanvasNode[] {
  return definition.nodes.map((node) => ({ id: node.id, type: "workflow", position: node.position, ariaLabel: `Workflow step: ${node.label}`, data: { kind: node.kind, label: node.label, config: node.config as Record<string, unknown> } }));
}
function toDefinition(nodes: CanvasNode[], edges: Edge[]): WorkflowDefinition {
  return {
    nodes: nodes.map((node) => ({ id: node.id, kind: node.data.kind, label: node.data.label, position: node.position, config: node.data.config }) as WorkflowNode),
    edges: edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, ...(edge.sourceHandle ? { sourceHandle: edge.sourceHandle as "true" | "false" } : {}) })),
  } as WorkflowDefinition;
}
function defaultConfig(kind: WorkflowNode["kind"]): Record<string, unknown> {
  switch (kind) {
    case "trigger.incoming_message": return {};
    case "trigger.domain_event": return { eventType: "CONTACT_CREATED" };
    case "condition.keyword": return { keyword: "pricing" };
    case "condition.conversation_state": return { field: "lead_exists" };
    case "condition.contact_has_tag": return { tagId: "" };
    case "condition.expression": return { expression: { op: "AND", children: [{ field: "contact_exists", operator: "equals", value: true }] } };
    case "whatsapp.send_text": return { text: "Thanks for reaching out, {{customerName}}. How can we help?" };
    case "crm.capture_lead": return {};
    case "crm.update_lead": return { status: "CONTACTED" };
    case "booking.create_request": return {};
    case "booking.update_request": return { status: "CONTACTED" };
    default: return {};
  }
}

function EditorCanvas({ initialWorkflow }: { initialWorkflow: InitialWorkflow }) {
  const router = useRouter();
  const { fitView, screenToFlowPosition } = useReactFlow();
  const parsed = validateWorkflowDefinition(initialWorkflow.definition);
  const initialDefinition = parsed.definition ?? (createTemplateFallback());
  const initialSavedDefinition = toDefinition(toCanvasNodes(initialDefinition), initialDefinition.edges as Edge[]);
  const [name, setName] = useState(initialWorkflow.name);
  const [description, setDescription] = useState(initialWorkflow.description ?? "");
  const [priority, setPriority] = useState(initialWorkflow.priority);
  const [nodes, setNodes] = useState<CanvasNode[]>(() => toCanvasNodes(initialDefinition));
  const [edges, setEdges] = useState<Edge[]>(() => initialDefinition.edges.map((edge) => ({ ...edge, ariaLabel: `Connection from ${initialDefinition.nodes.find((node) => node.id === edge.source)?.label ?? edge.source} to ${initialDefinition.nodes.find((node) => node.id === edge.target)?.label ?? edge.target}`, type: "smoothstep", markerEnd: { type: MarkerType.ArrowClosed, color: "#8191a0" } })));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [versions, setVersions] = useState(initialWorkflow.versions);
  const [activeVersion, setActiveVersion] = useState(initialWorkflow.activeVersion);
  const [status, setStatus] = useState(initialWorkflow.status);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [panel, setPanel] = useState<"settings" | "test" | "versions">("settings");
  const [testMessage, setTestMessage] = useState("Hi, can you tell me about your services?");
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [availableTags, setAvailableTags] = useState<Array<{ id: string; name: string }>>([]);
  const [availableAgents, setAvailableAgents] = useState<Array<{ id: string; label: string }>>([]);
  const [savedAt, setSavedAt] = useState<string | null>(initialWorkflow.updatedAt ?? null);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify({ name: initialWorkflow.name, description: initialWorkflow.description ?? "", priority: initialWorkflow.priority, definition: initialSavedDefinition }));
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [keyboardTargetId, setKeyboardTargetId] = useState("");
  const [keyboardBranch, setKeyboardBranch] = useState<"true" | "false">("true");
  const dialogCancelRef = useRef<HTMLButtonElement>(null);
  const dialogConfirmRef = useRef<HTMLButtonElement>(null);
  const confirmationTriggerRef = useRef<HTMLElement | null>(null);
  const selected = nodes.find((node) => node.id === selectedId) ?? null;
  const definition = useMemo(() => toDefinition(nodes, edges), [nodes, edges]);
  const validation = useMemo(() => validateWorkflowDefinition(definition), [definition]);
  const currentSnapshot = useMemo(() => JSON.stringify({ name, description, priority, definition }), [name, description, priority, definition]);
  const dirty = currentSnapshot !== savedSnapshot;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refit = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void fitView({ padding: 0.2, duration: 0 }); }, 120);
    };
    window.addEventListener("resize", refit);
    return () => { window.removeEventListener("resize", refit); if (timer) clearTimeout(timer); };
  }, [fitView]);
  useEffect(() => {
    if (!pendingConfirmation) return;
    dialogCancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setPendingConfirmation(null); }
      if (event.key === "Tab") {
        const first = dialogCancelRef.current;
        const last = dialogConfirmRef.current;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingConfirmation]);
  useEffect(() => { if (!pendingConfirmation) confirmationTriggerRef.current?.focus(); }, [pendingConfirmation]);
  useEffect(() => {
    let active = true;
    void fetch("/api/contact-tags").then((response) => response.ok ? response.json() : null).then((value) => {
      if (active && Array.isArray(value?.tags)) setAvailableTags(value.tags);
    }).catch(() => undefined);
    void fetch("/api/organizations/members").then((response) => response.ok ? response.json() : null).then((value) => {
      if (active && Array.isArray(value)) setAvailableAgents(value.filter((member: { role?: string; user?: { id?: string } }) => member.role === "AGENT" && member.user?.id).map((member: { user: { id: string; name?: string | null; email?: string } }) => ({ id: member.user.id, label: member.user.name || member.user.email || member.user.id })));
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  function createTemplateFallback() {
    return { nodes: [{ id: "incoming", kind: "trigger.incoming_message", label: "New WhatsApp message", position: { x: 80, y: 180 }, config: {} }, { id: "reply", kind: "ai.reply", label: "Answer with AI", position: { x: 390, y: 180 }, config: {} }, { id: "finish", kind: "conversation.end", label: "End workflow", position: { x: 700, y: 180 }, config: {} }], edges: [{ id: "incoming-reply", source: "incoming", target: "reply" }, { id: "reply-finish", source: "reply", target: "finish" }] } as WorkflowDefinition;
  }

  const onNodesChange = useCallback((changes: NodeChange<CanvasNode>[]) => setNodes((old) => applyNodeChanges(changes, old)), [setNodes]);
  const onEdgesChange = useCallback((changes: EdgeChange<Edge>[]) => setEdges((old) => applyEdgeChanges(changes, old)), [setEdges]);
  const connectionIssue = useCallback((connection: Connection, currentNodes = nodes, currentEdges = edges): string | null => {
    const source = currentNodes.find((node) => node.id === connection.source);
    const target = currentNodes.find((node) => node.id === connection.target);
    if (!source || !target) return "Choose an existing source and target step.";
    if (source.id === target.id) return "A step cannot connect to itself.";
    if (target.data.kind.startsWith("trigger.")) return "A trigger must stay at the start of the workflow.";
    if (["conversation.end", "conversation.handover", "conversation.pause_ai"].includes(source.data.kind)) return "This action ends the workflow and cannot have an outgoing connection.";
    const isCondition = source.data.kind.startsWith("condition.");
    if (isCondition && connection.sourceHandle !== "true" && connection.sourceHandle !== "false") return "Choose the true or false path for this condition.";
    if (!isCondition && connection.sourceHandle) return "Only conditions have true and false paths.";
    if (currentEdges.some((edge) => edge.source === source.id && edge.sourceHandle === (connection.sourceHandle ?? null))) return "That output already has a connection.";
    return null;
  }, [nodes, edges]);
  const onConnect = useCallback((connection: Connection) => {
    const issue = connectionIssue(connection);
    if (issue) { setNotice(issue); return; }
    const sourceLabel = nodes.find((node) => node.id === connection.source)?.data.label ?? connection.source;
    const targetLabel = nodes.find((node) => node.id === connection.target)?.data.label ?? connection.target;
    setEdges((old) => addEdge({ ...connection, id: `edge_${crypto.randomUUID()}`, ariaLabel: `Connection from ${sourceLabel} to ${targetLabel}`, type: "smoothstep", markerEnd: { type: MarkerType.ArrowClosed, color: "#8191a0" } }, old));
    setNotice("Connection added.");
  }, [connectionIssue, nodes, setEdges, setNotice]);

  function addNode(kind: WorkflowNode["kind"], position?: { x: number; y: number }) {
    const id = `${kind.split(".").at(-1)}_${crypto.randomUUID().slice(0, 8)}`;
    const node: CanvasNode = { id, type: "workflow", ariaLabel: `Workflow step: ${labels[kind]}`, position: position ?? { x: 300 + (nodes.length % 3) * 36, y: 120 + nodes.length * 30 }, data: { kind, label: labels[kind], config: defaultConfig(kind) } };
    setNodes((old) => [...old, node]); setSelectedId(id); setPanel("settings"); setNotice("Node added. Connect it to the workflow.");
  }
  function updateSelected(update: Partial<CanvasData> & { config?: Record<string, unknown> }) {
    if (!selectedId) return;
    setNodes((old) => old.map((node) => node.id === selectedId ? { ...node, ...(update.label !== undefined ? { ariaLabel: `Workflow step: ${update.label}` } : {}), data: { ...node.data, ...update, config: update.config ? { ...node.data.config, ...update.config } : node.data.config } } : node));
  }
  function duplicateSelected() {
    if (!selected) return;
    const id = `${selected.data.kind.split(".").at(-1)}_${crypto.randomUUID().slice(0, 8)}`;
    setNodes((old) => [...old, { ...selected, id, selected: false, position: { x: selected.position.x + 48, y: selected.position.y + 80 }, data: structuredClone(selected.data) }]);
    setSelectedId(id);
  }
  function deleteSelected() {
    if (!selectedId) return;
    confirmationTriggerRef.current = document.activeElement as HTMLElement | null;
    setPendingConfirmation({ kind: "delete-node", nodeId: selectedId });
  }
  function performConfirmedAction() {
    if (!pendingConfirmation) return;
    if (pendingConfirmation.kind === "delete-node") {
      const { nodeId } = pendingConfirmation;
      const attached = edges.filter((edge) => edge.source === nodeId || edge.target === nodeId).length;
      setNodes((old) => old.filter((node) => node.id !== nodeId));
      setEdges((old) => old.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
      setSelectedId(null);
      setNotice(`Step removed${attached ? ` with ${attached} connection${attached === 1 ? "" : "s"}` : ""}. Save the draft to keep this change.`);
    } else if (pendingConfirmation.kind === "delete-edge") {
      setEdges((old) => old.filter((edge) => !pendingConfirmation.edgeIds.includes(edge.id)));
      setNotice("Connection removed. Save the draft to keep this change.");
    }
    setPendingConfirmation(null);
  }
  const onBeforeDelete = useCallback(async ({ nodes: deletingNodes, edges: deletingEdges }: { nodes: CanvasNode[]; edges: Edge[] }) => {
    confirmationTriggerRef.current = document.activeElement as HTMLElement | null;
    if (deletingNodes.length) setPendingConfirmation({ kind: "delete-node", nodeId: deletingNodes[0].id });
    else if (deletingEdges.length) setPendingConfirmation({ kind: "delete-edge", edgeIds: deletingEdges.map((edge) => edge.id) });
    return false;
  }, [setPendingConfirmation]);
  function connectWithKeyboard() {
    if (!selected) return;
    const sourceHandle = selected.data.kind.startsWith("condition.") ? keyboardBranch : undefined;
    const connection: Connection = { source: selected.id, target: keyboardTargetId, sourceHandle: sourceHandle ?? null, targetHandle: null };
    const issue = connectionIssue(connection);
    if (issue) { setNotice(issue); return; }
    onConnect(connection);
  }

  async function saveDraft() {
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(`/api/automations/${initialWorkflow.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, description, priority, definition }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Could not save this draft.");
      setSavedSnapshot(currentSnapshot); setSavedAt(new Date().toISOString());
      setNotice(validation.issues.length ? `Draft saved with ${validation.issues.length} validation items.` : "Draft saved."); router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save this draft."); }
    finally { setBusy(false); }
  }
  async function publish() {
    if (!validation.definition || validation.issues.length) { setNotice("Fix the validation items shown in the right panel before publishing."); return; }
    confirmationTriggerRef.current = document.activeElement as HTMLElement | null;
    setPendingConfirmation({ kind: "publish" });
  }
  async function confirmPublish() {
    setBusy(true); setNotice(null);
    try {
      const saved = await fetch(`/api/automations/${initialWorkflow.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, description, priority, definition }) });
      if (!saved.ok) throw new Error((await saved.json()).error ?? "Could not save this draft.");
      setSavedSnapshot(currentSnapshot); setSavedAt(new Date().toISOString());
      const response = await fetch(`/api/automations/${initialWorkflow.id}/publish`, { method: "POST" });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Could not publish this version.");
      setVersions((old) => [{ id: result.version.id, version: result.version.version, publishedAt: result.version.publishedAt }, ...old]);
      setNotice(`Version ${result.version.version} published. Activate it when you are ready.`); router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not publish this version."); }
    finally { setBusy(false); }
  }
  async function activate(version: number) {
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(`/api/automations/${initialWorkflow.id}/activate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Could not activate this version.");
      setActiveVersion(version); setStatus("ACTIVE"); setNotice(`Version ${version} is live for new incoming messages.`); router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not activate this version."); }
    finally { setBusy(false); }
  }
  async function deactivate() {
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(`/api/automations/${initialWorkflow.id}/activate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: false }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Could not pause workflow.");
      setStatus("DISABLED"); setNotice("Workflow paused. Existing executions keep their published version."); router.refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not pause workflow."); }
    finally { setBusy(false); }
  }
  async function simulate() {
    setBusy(true); setSimulation(null); setNotice(null);
    try {
      const response = await fetch(`/api/automations/${initialWorkflow.id}/simulate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ definition, message: testMessage }) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error ?? "Simulation failed.");
      setSimulation(result);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Simulation failed."); }
    finally { setBusy(false); }
  }

  return (
    <div className="-mx-2 overflow-hidden rounded-2xl border border-[#dbe2e7] bg-white shadow-sm sm:-mx-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e8eb] px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/automations" onClick={(event) => { if (dirty && !window.confirm("You have unsaved workflow changes. Leave without saving?")) event.preventDefault(); }} aria-label="Back to automations" className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><ArrowLeft className="size-4" /></Link>
          <div className="min-w-0"><div className="flex items-center gap-2"><Workflow className="size-4 shrink-0 text-primary" /><input value={name} onChange={(event) => setName(event.target.value)} aria-label="Workflow name" className="w-full min-w-0 max-w-[38vw] truncate border-0 bg-transparent p-0 text-base font-semibold text-[#172531] outline-none focus:ring-0 sm:min-w-40 sm:max-w-none" /></div><div className="mt-0.5 text-xs text-slate-500">{status === "ACTIVE" ? `Live version ${activeVersion}` : status === "DISABLED" ? "Paused" : versions.length ? `Draft · published v${versions[0].version}` : "Draft · not published"}{dirty ? " · Unsaved changes" : savedAt ? ` · Saved ${new Date(savedAt).toLocaleTimeString()}` : ""}</div></div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => { setPanel("test"); setSimulation(null); }}><Play className="size-3.5" /> Test</Button>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void saveDraft()}><Save className="size-3.5" /> {busy ? "Saving…" : "Save"}</Button>
          <Button size="sm" disabled={busy} onClick={() => void publish()}>{busy ? "Working…" : "Publish"}</Button>
          {status === "ACTIVE" ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void deactivate()}>Pause</Button> : versions.length ? <Button variant="outline" size="sm" disabled={busy} onClick={() => void activate(versions[0].version)}>Activate v{versions[0].version}</Button> : null}
        </div>
      </header>

      <div className="workflow-editor-shell">
        <aside className="workflow-node-library">
          <div className="mb-4"><div className="text-xs font-semibold text-[#d9e3e8]">Add a step</div><div className="mt-1 text-[11px] text-[#8293a1]">Drag the connections to route a message.</div></div>
          <div className="workflow-library-group">Trigger</div>
          <NodeAddButton kind="trigger.incoming_message" onAdd={addNode} />
          <NodeAddButton kind="trigger.domain_event" onAdd={addNode} />
          <div className="workflow-library-group">Logic</div>
          <NodeAddButton kind="condition.keyword" onAdd={addNode} />
          <NodeAddButton kind="condition.conversation_state" onAdd={addNode} />
          <NodeAddButton kind="condition.contact_has_tag" onAdd={addNode} />
          <NodeAddButton kind="condition.expression" onAdd={addNode} />
          <div className="workflow-library-group">AI</div>
          <NodeAddButton kind="ai.reply" onAdd={addNode} />
          <div className="workflow-library-group">WhatsApp</div>
          <NodeAddButton kind="whatsapp.send_text" onAdd={addNode} />
          <div className="workflow-library-group">CRM and bookings</div>
          <NodeAddButton kind="crm.capture_lead" onAdd={addNode} />
          <NodeAddButton kind="crm.update_lead" onAdd={addNode} />
          <NodeAddButton kind="crm.add_contact_tag" onAdd={addNode} />
          <NodeAddButton kind="crm.remove_contact_tag" onAdd={addNode} />
          <NodeAddButton kind="booking.create_request" onAdd={addNode} />
          <NodeAddButton kind="booking.update_request" onAdd={addNode} />
          <div className="workflow-library-group">Conversation</div>
          <NodeAddButton kind="conversation.handover" onAdd={addNode} />
          <NodeAddButton kind="conversation.internal_note" onAdd={addNode} />
          <NodeAddButton kind="conversation.assign_agent" onAdd={addNode} />
          <NodeAddButton kind="conversation.notify_team" onAdd={addNode} />
          <NodeAddButton kind="conversation.pause_ai" onAdd={addNode} />
          <NodeAddButton kind="conversation.end" onAdd={addNode} />
          <div className="mt-5 border-t border-white/10 pt-4"><Link href="/automations/history" className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs text-[#aebbc5] hover:bg-white/5"><Clock3 className="size-3.5" /> Execution history</Link></div>
        </aside>

        <main className="workflow-canvas-area" aria-label="Workflow canvas">
          <div className="workflow-canvas-topline"><span><MousePointer2 className="size-3.5" /> Select, move and connect steps</span><button type="button" onClick={() => fitView({ padding: 0.22, duration: 180 })}>Fit view</button></div>
          <div className="workflow-canvas" onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; }} onDrop={(event) => {
            event.preventDefault();
            const kind = event.dataTransfer.getData("application/workflow-node") as WorkflowNode["kind"];
            if (!kind || !labels[kind]) return;
            addNode(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
          }}>
            <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} isValidConnection={(connection) => connectionIssue({ source: connection.source, target: connection.target, sourceHandle: connection.sourceHandle ?? null, targetHandle: connection.targetHandle ?? null }) === null} onBeforeDelete={onBeforeDelete} nodesFocusable edgesFocusable minZoom={0.12} maxZoom={2} ariaLabelConfig={{ "node.a11yDescription.default": "Workflow step. Use the arrow keys to move between steps and Enter to select.", "edge.a11yDescription.default": "Workflow connection. Press Backspace or Delete to request removal." }}
              onNodeClick={(_event, node) => { setSelectedId(node.id); setPanel("settings"); }} onPaneClick={() => setSelectedId(null)}
              onEdgeClick={(_event, edge) => setSelectedEdgeId(edge.id)} fitView fitViewOptions={{ padding: 0.2 }} deleteKeyCode={["Backspace", "Delete"]} selectionOnDrag panOnDrag zoomOnScroll zoomOnPinch
              proOptions={{ hideAttribution: true }}>
              <Background color="#405260" gap={24} size={1} variant={BackgroundVariant.Dots} />
              <Controls position="bottom-left" showInteractive={false} />
              <MiniMap position="bottom-right" nodeColor={(node) => { const data = node.data as CanvasData; return data.kind === "conversation.handover" ? "#ef8c78" : data.kind.startsWith("trigger") ? "#52c78b" : "#7f9bb0"; }} maskColor="rgba(13, 24, 34, .72)" />
            </ReactFlow>
            {!nodes.length && <div className="workflow-canvas-empty"><div className="mx-auto grid size-12 place-items-center rounded-2xl bg-white/10 text-white"><Plus className="size-5" /></div><p className="mt-3 text-sm font-medium text-white">Add a step to begin</p><p className="mt-1 text-xs text-[#a2b1be]">Start with an incoming WhatsApp message trigger.</p><button type="button" onClick={() => addNode("trigger.incoming_message")} className="mt-4 rounded-lg bg-[#25d366] px-3 py-2 text-xs font-semibold text-[#10231a]">Add trigger</button></div>}
          </div>
          {notice && <div role="status" className="workflow-notice"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}><X className="size-3.5" /></button></div>}
        </main>

        <aside className="workflow-properties">
          <div className="flex border-b border-[#e2e8eb]">
            <button type="button" onClick={() => setPanel("settings")} className={`workflow-tab ${panel === "settings" ? "workflow-tab-active" : ""}`}><Settings2 className="size-3.5" /> Configure</button>
            <button type="button" onClick={() => setPanel("versions")} className={`workflow-tab ${panel === "versions" ? "workflow-tab-active" : ""}`}>Versions</button>
          </div>
          {panel === "test" ? <div className="space-y-4 p-4">
            <div className="flex items-start justify-between"><div><h2 className="text-sm font-semibold text-[#1b2a35]">Test this workflow</h2><p className="mt-1 text-xs leading-5 text-slate-500">Simulation only. It will not send a WhatsApp message or change customer records.</p></div><button aria-label="Close test panel" onClick={() => setPanel("settings")} className="text-slate-400 hover:text-slate-700"><X className="size-4" /></button></div>
            <label className="block text-xs font-medium text-slate-600" htmlFor="workflow-test-message">Example customer message</label>
            <Textarea id="workflow-test-message" value={testMessage} onChange={(event) => setTestMessage(event.target.value)} rows={4} maxLength={3000} />
            <Button className="w-full" disabled={busy} onClick={() => void simulate()}><Play className="size-4" /> {busy ? "Running simulation…" : "Run simulation"}</Button>
            {simulation && <div className="space-y-3 rounded-xl border border-[#dbe6df] bg-[#f4faf6] p-3"><div className="flex items-center gap-2 text-xs font-semibold text-[#17643a]"><Check className="size-4" /> {simulation.triggered ? "Simulation completed" : "Trigger not matched"}</div><div className="space-y-2">{simulation.steps.map((step, index) => <div key={`${step.nodeId}-${index}`} className="border-l-2 border-[#a6d6b6] pl-3"><div className="text-xs font-medium text-[#23342a]">{step.label}</div><div className="mt-0.5 text-[11px] leading-4 text-[#607267]">{step.detail}</div></div>)}</div>{simulation.reply && <div className="rounded-lg bg-white p-3 text-xs leading-5 text-slate-700"><div className="mb-1 font-semibold">Simulated reply</div>{simulation.reply}</div>}{simulation.knowledgeSources.length > 0 && <div className="space-y-2 rounded-lg border bg-white p-3 text-[11px] text-slate-600"><div className="font-semibold">Retrieved source references</div>{simulation.knowledgeSources.map((source) => <div key={source.id} className="break-all"><span className="font-medium">{source.title}</span><span className="block font-mono text-[10px]">Chunk {source.id}{typeof source.score === "number" ? ` · score ${source.score.toFixed(3)}` : ""}</span><span>{source.sourceType}</span></div>)}</div>}</div>}
            {notice && <p role="alert" className="text-xs text-red-700">{notice}</p>}
          </div> : panel === "versions" ? <div className="space-y-4 p-4">
            <div><h2 className="text-sm font-semibold text-[#1b2a35]">Published versions</h2><p className="mt-1 text-xs leading-5 text-slate-500">Versions are immutable. Activating one applies it to new messages; executions keep the version they started with.</p></div>
            {versions.length ? <div className="space-y-2">{versions.map((version) => <div key={version.id} className="flex items-center justify-between rounded-xl border border-[#e3e8eb] p-3"><div><div className="text-xs font-semibold text-[#1b2a35]">Version {version.version}{activeVersion === version.version && <span className="ml-2 rounded-full bg-[#e6f5eb] px-2 py-0.5 text-[10px] text-[#17643a]">Live</span>}</div><div className="mt-1 text-[11px] text-slate-500">{new Date(version.publishedAt).toLocaleString()}</div></div>{activeVersion !== version.version && <Button size="sm" variant="outline" disabled={busy} onClick={() => void activate(version.version)}>Restore</Button>}</div>)}</div> : <div className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">Publish a validated workflow to create its first version.</div>}
            {status === "ACTIVE" && <Button variant="outline" className="w-full" disabled={busy} onClick={() => void deactivate()}>Pause new executions</Button>}
          </div> : <div className="space-y-5 p-4">
            {selected ? <>
              <div className="flex items-start justify-between"><div><div className="flex items-center gap-2 text-sm font-semibold text-[#1b2a35]">{labels[selected.data.kind]}</div><div className="mt-1 text-[11px] text-slate-500">Configure this step for the current workflow.</div></div><div className="flex gap-1"><button onClick={duplicateSelected} aria-label="Duplicate node" title="Duplicate node" className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100"><Copy className="size-3.5" /></button><button onClick={deleteSelected} aria-label="Delete node" title="Delete node" className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"><Trash2 className="size-3.5" /></button></div></div>
              <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3" aria-label="Keyboard connection controls"><h3 className="text-xs font-semibold text-slate-700">Connect with keyboard</h3><p className="text-[11px] leading-4 text-slate-500">Choose a destination and connect this selected step. Condition steps also need a true or false path.</p><label className="block space-y-1 text-[11px] text-slate-600">Destination<select aria-label="Connection destination" className="h-9 w-full rounded-md border bg-white px-2 text-sm" value={keyboardTargetId} onChange={(event) => setKeyboardTargetId(event.target.value)}><option value="">Choose a step</option>{nodes.filter((node) => node.id !== selected.id).map((node) => <option key={node.id} value={node.id}>{node.data.label}</option>)}</select></label>{selected.data.kind.startsWith("condition.") && <label className="block space-y-1 text-[11px] text-slate-600">Condition path<select aria-label="Condition path" className="h-9 w-full rounded-md border bg-white px-2 text-sm" value={keyboardBranch} onChange={(event) => setKeyboardBranch(event.target.value as "true" | "false")}><option value="true">True</option><option value="false">False</option></select></label>}<Button type="button" size="sm" variant="outline" disabled={!keyboardTargetId} onClick={connectWithKeyboard}>Create connection</Button></section>
              <label className="block space-y-1.5 text-xs font-medium text-slate-600">Step name<Input value={selected.data.label} onChange={(event) => updateSelected({ label: event.target.value })} maxLength={80} /></label>
              {selected.data.kind === "trigger.incoming_message" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Only start when message includes (optional)<Input value={String(selected.data.config.keyword ?? "")} onChange={(event) => updateSelected({ config: { keyword: event.target.value || undefined } })} placeholder="Leave blank for every message" maxLength={80} /></label>}
              {selected.data.kind === "trigger.domain_event" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Start when<select value={String(selected.data.config.eventType ?? "CONTACT_CREATED")} onChange={(event) => updateSelected({ config: { eventType: event.target.value } })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{DOMAIN_EVENT_TYPES.map((eventType) => <option key={eventType} value={eventType}>{eventType.replaceAll("_", " ").toLocaleLowerCase()}</option>)}</select><span className="block font-normal text-slate-400">Domain events are persisted with the business change and dispatched by the worker. Chained actions are loop guarded.</span></label>}
              {selected.data.kind === "condition.keyword" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Keyword to look for<Input value={String(selected.data.config.keyword ?? "")} onChange={(event) => updateSelected({ config: { keyword: event.target.value } })} placeholder="e.g. pricing" maxLength={80} /></label>}
              {selected.data.kind === "condition.conversation_state" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Check state<select value={String(selected.data.config.field ?? "lead_exists")} onChange={(event) => updateSelected({ config: { field: event.target.value } })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="lead_exists">A lead exists for this conversation</option><option value="booking_exists">A booking request exists</option><option value="assigned">Conversation is assigned</option><option value="ai_paused">AI replies are paused</option></select></label>}
              {selected.data.kind === "condition.expression" && <div className="space-y-2"><h3 className="text-xs font-semibold text-slate-600">Build condition</h3><ConditionBuilder expression={selected.data.config.expression as ConditionExpression} onChange={(expression) => updateSelected({ config: { expression } })} /></div>}
              {(selected.data.kind === "condition.contact_has_tag" || selected.data.kind === "crm.add_contact_tag" || selected.data.kind === "crm.remove_contact_tag") && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Business tag<select value={String(selected.data.config.tagId ?? "")} onChange={(event) => updateSelected({ config: { tagId: event.target.value } })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Select a tag</option>{availableTags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select><span className="block font-normal text-slate-400">Tags are managed in Contacts. Only tags in this business are available.</span></label>}
              {selected.data.kind === "conversation.internal_note" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Private team note<Textarea value={String(selected.data.config.content ?? "")} onChange={(event) => updateSelected({ config: { content: event.target.value } })} maxLength={2000} rows={5} placeholder="Visible only to your team" /><span className="block font-normal text-amber-700">This content is never sent to customers or passed into AI context.</span></label>}
              {selected.data.kind === "conversation.assign_agent" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Assign to<select value={String(selected.data.config.agentUserId ?? "")} onChange={(event) => updateSelected({ config: { agentUserId: event.target.value } })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Select an agent</option>{availableAgents.map((agent) => <option key={agent.id} value={agent.id}>{agent.label}</option>)}</select><span className="block font-normal text-slate-400">Only active organization members with the Agent role are listed. Assignment changes are recorded in the audit history.</span></label>}
              {selected.data.kind === "conversation.notify_team" && <div className="space-y-3"><label className="block space-y-1.5 text-xs font-medium text-slate-600">Title<Input value={String(selected.data.config.title ?? "")} onChange={(event) => updateSelected({ config: { title: event.target.value } })} maxLength={160} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Notification message<Textarea value={String(selected.data.config.body ?? "")} onChange={(event) => updateSelected({ config: { body: event.target.value } })} maxLength={500} rows={3} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Recipients<select value={String(selected.data.config.audience ?? "OWNERS_ADMINS")} onChange={(event) => updateSelected({ config: { audience: event.target.value } })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="OWNERS_ADMINS">Owners and admins</option><option value="ALL_MEMBERS">All team members</option></select></label><p className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">Creates an in-app notification linked to this conversation. Replays do not create duplicates.</p></div>}
              {selected.data.kind === "whatsapp.send_text" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Reply text<Textarea value={String(selected.data.config.text ?? "")} onChange={(event) => updateSelected({ config: { text: event.target.value } })} rows={6} maxLength={4096} /><span className="block font-normal text-slate-400">Personalize with the customer name, business name or latest message token.</span></label>}
              {selected.data.kind === "crm.capture_lead" && <label className="block space-y-1.5 text-xs font-medium text-slate-600">Enquiry category<Input value={String(selected.data.config.serviceNeeded ?? "")} onChange={(event) => updateSelected({ config: { serviceNeeded: event.target.value || undefined } })} placeholder="Optional category or service" maxLength={160} /><span className="block font-normal text-slate-400">Updates the open lead for this customer/conversation when one exists.</span></label>}
              {selected.data.kind === "crm.update_lead" && <div className="space-y-3"><p className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">Targets the latest lead linked to this conversation. A missing lead is reported as a permanent workflow error.</p><label className="block space-y-1.5 text-xs font-medium text-slate-600">Enquiry category<Input value={String(selected.data.config.serviceNeeded ?? "")} onChange={(event) => updateSelected({ config: { serviceNeeded: event.target.value || undefined } })} maxLength={160} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Lead status<select value={String(selected.data.config.status ?? "")} onChange={(event) => updateSelected({ config: { status: event.target.value || undefined } })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Keep existing status</option><option value="NEW">New</option><option value="CONTACTED">Contacted</option><option value="CLOSED">Closed</option></select></label></div>}
              {selected.data.kind === "booking.create_request" && <div className="space-y-3"><p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">Creates a request for staff confirmation. This node does not check calendar availability or confirm an appointment.</p><label className="block space-y-1.5 text-xs font-medium text-slate-600">Service requested<Input value={String(selected.data.config.serviceRequested ?? "")} onChange={(event) => updateSelected({ config: { serviceRequested: event.target.value || undefined } })} maxLength={160} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Preferred date<Textarea value={String(selected.data.config.preferredDateText ?? "")} onChange={(event) => updateSelected({ config: { preferredDateText: event.target.value || undefined } })} maxLength={120} rows={2} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Preferred time<Textarea value={String(selected.data.config.preferredTimeText ?? "")} onChange={(event) => updateSelected({ config: { preferredTimeText: event.target.value || undefined } })} maxLength={120} rows={2} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Internal note<Input value={String(selected.data.config.notes ?? "")} onChange={(event) => updateSelected({ config: { notes: event.target.value || undefined } })} maxLength={1000} /></label></div>}
              {selected.data.kind === "booking.update_request" && <div className="space-y-3"><p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">Updates the latest request linked to this conversation. This never confirms calendar availability.</p><label className="block space-y-1.5 text-xs font-medium text-slate-600">Service requested<Input value={String(selected.data.config.serviceRequested ?? "")} onChange={(event) => updateSelected({ config: { serviceRequested: event.target.value || undefined } })} maxLength={160} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Preferred date<Textarea value={String(selected.data.config.preferredDateText ?? "")} onChange={(event) => updateSelected({ config: { preferredDateText: event.target.value || undefined } })} maxLength={120} rows={2} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Preferred time<Textarea value={String(selected.data.config.preferredTimeText ?? "")} onChange={(event) => updateSelected({ config: { preferredTimeText: event.target.value || undefined } })} maxLength={120} rows={2} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Internal note<Input value={String(selected.data.config.notes ?? "")} onChange={(event) => updateSelected({ config: { notes: event.target.value || undefined } })} maxLength={1000} /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Request status<select value={String(selected.data.config.status ?? "")} onChange={(event) => updateSelected({ config: { status: event.target.value || undefined } })} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"><option value="">Keep current status</option><option value="NEW">New</option><option value="CONTACTED">Contacted</option><option value="CLOSED">Closed</option></select></label></div>}
              {selected.data.kind === "ai.reply" && <div className="rounded-xl bg-[#f1f6f4] p-3 text-xs leading-5 text-[#4b6055]">Uses your business profile, active FAQs and ready knowledge documents. AI usage limits still apply. Replies are sent only through the WhatsApp outbox.</div>}
              {(selected.data.kind === "conversation.handover" || selected.data.kind === "conversation.pause_ai") && <div className="rounded-xl bg-[#fff4f1] p-3 text-xs leading-5 text-[#825147]">This action stops automatic replies for the conversation. A team member can continue in the inbox.</div>}
              <div className="border-t border-[#e5eaed] pt-4"><div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-semibold text-[#30404a]">Validation</h3><span className={`text-[10px] ${validation.issues.length ? "text-amber-700" : "text-emerald-700"}`}>{validation.issues.length ? `${validation.issues.length} issue${validation.issues.length === 1 ? "" : "s"}` : "Ready"}</span></div>{validation.issues.length ? <ul className="space-y-2 text-[11px] leading-4 text-[#7b5b23]">{validation.issues.slice(0, 6).map((issue, index) => <li key={`${issue.code}-${issue.nodeId ?? index}`} className="flex gap-2"><CircleHelp className="mt-0.5 size-3 shrink-0" />{issue.message}</li>)}</ul> : <p className="text-[11px] leading-4 text-slate-500">All nodes are connected and the graph has no loops.</p>}</div>
            </> : <div className="space-y-4"><div><h2 className="text-sm font-semibold text-[#1b2a35]">Workflow settings</h2><p className="mt-1 text-xs text-slate-500">Set how this flow ranks when several workflows match.</p></div><label className="block space-y-1.5 text-xs font-medium text-slate-600">Description<Textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={4} maxLength={1000} placeholder="What does this workflow do?" /></label><label className="block space-y-1.5 text-xs font-medium text-slate-600">Priority<Input type="number" min={0} max={10000} value={priority} onChange={(event) => setPriority(Number(event.target.value))} /><span className="block font-normal text-slate-400">Lower numbers run first. Only one workflow handles each incoming message.</span></label><div className="rounded-xl border border-[#e4eaed] bg-slate-50 p-3 text-[11px] leading-5 text-slate-600">The existing WhatsApp worker and message outbox process live events. This editor does not send test messages.</div><Button variant="outline" className="w-full" disabled={busy} onClick={() => void saveDraft()}><Save className="size-4" /> Save draft</Button></div>}
          </div>}
        </aside>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e8eb] bg-white px-4 py-2 text-[11px] text-slate-500"><span>{nodes.length} steps · {edges.length} connections · {validation.issues.length ? `${validation.issues.length} validation item${validation.issues.length === 1 ? "" : "s"}` : "Graph is valid"}</span><span className="flex items-center gap-2">{selectedEdgeId && edges.some((edge) => edge.id === selectedEdgeId) && <button type="button" aria-label="Delete selected connection" onClick={() => setPendingConfirmation({ kind: "delete-edge", edgeIds: [selectedEdgeId] })} className="text-red-700 hover:text-red-900">Delete selected connection</button>}<button type="button" onClick={() => setPanel("test")} className="hover:text-slate-800">Test flow</button><button type="button" onClick={() => fitView({ padding: 0.22 })} className="hover:text-slate-800">Center canvas</button></span></footer>
      {pendingConfirmation && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingConfirmation(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="workflow-confirm-title" aria-describedby="workflow-confirm-description" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"><h2 id="workflow-confirm-title" className="text-base font-semibold text-slate-900">{pendingConfirmation.kind === "publish" ? "Publish this workflow?" : pendingConfirmation.kind === "delete-node" ? "Delete this step?" : "Delete this connection?"}</h2><p id="workflow-confirm-description" className="mt-2 text-sm leading-6 text-slate-600">{pendingConfirmation.kind === "publish" ? `This creates an immutable version from the current valid draft. ${dirty ? "Your unsaved changes will be saved first." : ""} ${versions.length ? `The next version will be v${versions[0].version + 1}.` : "This is the first published version."}` : pendingConfirmation.kind === "delete-node" ? `The step and its ${edges.filter((edge) => edge.source === pendingConfirmation.nodeId || edge.target === pendingConfirmation.nodeId).length} connected path(s) will be removed from this draft. Published versions and running executions are unchanged.` : "The selected path will be removed from this draft. Published versions and running executions are unchanged."}</p>{pendingConfirmation.kind === "publish" && <div className="mt-3 max-h-36 overflow-auto rounded-lg bg-amber-50 p-3 text-xs text-amber-900">{validation.issues.length ? <><div className="font-semibold">Validation items</div><ul className="mt-1 list-disc space-y-1 pl-4">{validation.issues.map((issue, index) => <li key={`${issue.code}-${issue.edgeId ?? issue.nodeId ?? index}`}>{issue.message}</li>)}</ul></> : "Validation passed. The workflow can be published."}</div>}<div className="mt-5 flex justify-end gap-2"><Button ref={dialogCancelRef} type="button" variant="outline" onClick={() => setPendingConfirmation(null)}>Cancel</Button><Button ref={dialogConfirmRef} type="button" disabled={pendingConfirmation.kind === "publish" && (busy || validation.issues.length > 0)} variant={pendingConfirmation.kind === "publish" ? "default" : "destructive"} onClick={() => pendingConfirmation.kind === "publish" ? (setPendingConfirmation(null), void confirmPublish()) : performConfirmedAction()}>{pendingConfirmation.kind === "publish" ? "Publish workflow" : "Delete"}</Button></div></section></div>}
    </div>
  );
}

function NodeAddButton({ kind, onAdd }: { kind: WorkflowNode["kind"]; onAdd: (kind: WorkflowNode["kind"]) => void }) {
  const Icon = icons[kind];
  return <button type="button" aria-label={`Add ${labels[kind]} step`} title={labels[kind]} draggable onDragStart={(event) => { event.dataTransfer.setData("application/workflow-node", kind); event.dataTransfer.effectAllowed = "copy"; }} onClick={() => onAdd(kind)} className="workflow-library-button"><Icon className="size-4" /><span>{labels[kind]}</span><Plus className="ml-auto size-3.5 opacity-50" /></button>;
}

export function WorkflowEditor({ initialWorkflow }: { initialWorkflow: InitialWorkflow }) {
  return <ReactFlowProvider><EditorCanvas initialWorkflow={initialWorkflow} /></ReactFlowProvider>;
}
