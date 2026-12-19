import { conditionExpressionSchema } from "@/lib/automation/conditions";
import { DOMAIN_EVENT_TYPES } from "@/lib/automation/events/event-types";
import { z } from "zod";

const emptyConfig = z.object({}).strict();
const replyTemplate = z.string().trim().min(1).max(4096).superRefine((text, ctx) => {
  for (const match of text.matchAll(/\{\{([^}]*)\}\}/g)) {
    if (!["customerName", "businessName", "message"].includes(match[1])) ctx.addIssue({ code: "custom", message: `Unsupported message token: ${match[1]}` });
  }
});
export const nodeKinds = [
  "trigger.incoming_message",
  "trigger.domain_event",
  "condition.keyword",
  "condition.conversation_state",
  "condition.contact_has_tag",
  "condition.expression",
  "ai.reply",
  "whatsapp.send_text",
  "whatsapp.send_template",
  "crm.capture_lead",
  "crm.update_lead",
  "crm.add_contact_tag",
  "crm.remove_contact_tag",
  "booking.create_request",
  "booking.update_request",
  "conversation.handover",
  "conversation.internal_note",
  "conversation.assign_agent",
  "conversation.notify_team",
  "conversation.pause_ai",
  "conversation.end",
] as const;

const configByKind = {
  "trigger.incoming_message": z.object({ keyword: z.string().trim().max(80).optional() }).strict(),
  "trigger.domain_event": z.object({ eventType: z.enum(DOMAIN_EVENT_TYPES) }).strict(),
  "condition.keyword": z.object({ keyword: z.string().trim().min(1).max(80) }).strict(),
  "condition.conversation_state": z.object({ field: z.enum(["lead_exists", "booking_exists", "assigned", "ai_paused"]) }).strict(),
  "condition.contact_has_tag": z.object({ tagId: z.string().min(1).max(64) }).strict(),
  "condition.expression": z.object({ expression: conditionExpressionSchema }).strict(),
  "ai.reply": emptyConfig,
  "whatsapp.send_text": z.object({ text: replyTemplate }).strict(),
  "whatsapp.send_template": z.object({
    templateId: z.string().min(1).max(64),
    bodyParams: z.array(z.string().trim().min(1).max(500)).max(20).optional(),
    headerTextParam: z.string().trim().min(1).max(500).optional(),
    headerMediaLink: z.string().url().max(1000).optional(),
    buttonUrlParams: z.array(z.object({ index: z.number().int().min(0).max(9), text: z.string().trim().min(1).max(500) })).max(5).optional(),
  }).strict(),
  "crm.capture_lead": z.object({ serviceNeeded: z.string().trim().max(160).optional() }).strict(),
  "crm.update_lead": z.object({ serviceNeeded: z.string().trim().max(160).optional(), status: z.enum(["NEW", "CONTACTED", "CLOSED"]).optional() }).strict().refine((config) => Object.values(config).some((value) => value !== undefined), "Set a lead field to update."),
  "crm.add_contact_tag": z.object({ tagId: z.string().min(1).max(64) }).strict(),
  "crm.remove_contact_tag": z.object({ tagId: z.string().min(1).max(64) }).strict(),
  "booking.create_request": z.object({
    serviceRequested: z.string().trim().max(160).optional(),
    preferredDateText: z.string().trim().max(120).optional(),
    preferredTimeText: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(1000).optional(),
    offerCandidateSlots: z.boolean().optional(),
    chosenSlotStartAt: z.string().datetime().optional(),
    chosenSlotEndAt: z.string().datetime().optional(),
  }).strict(),
  "booking.update_request": z.object({
    serviceRequested: z.string().trim().max(160).optional(),
    preferredDateText: z.string().trim().max(120).optional(),
    preferredTimeText: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(1000).optional(),
    status: z.enum(["NEW", "CONTACTED", "CLOSED"]).optional(),
  }).strict().refine((config) => Object.values(config).some((value) => value !== undefined), "Set a booking field to update."),
  "conversation.handover": emptyConfig,
  "conversation.internal_note": z.object({ content: z.string().trim().min(1).max(2000) }).strict(),
  "conversation.assign_agent": z.object({ agentUserId: z.string().min(1).max(64) }).strict(),
  "conversation.notify_team": z.object({ title: z.string().trim().min(1).max(160), body: z.string().trim().min(1).max(500), audience: z.enum(["OWNERS_ADMINS", "ALL_MEMBERS"]) }).strict(),
  "conversation.pause_ai": emptyConfig,
  "conversation.end": emptyConfig,
} satisfies Record<(typeof nodeKinds)[number], z.ZodTypeAny>;

const baseNode = {
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  label: z.string().trim().min(1).max(80),
  position: z.object({ x: z.number().finite().min(-100_000).max(100_000), y: z.number().finite().min(-100_000).max(100_000) }).strict(),
};
export const workflowNodeSchema = z.discriminatedUnion("kind", [
  z.object({ ...baseNode, kind: z.literal("trigger.incoming_message"), config: configByKind["trigger.incoming_message"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("trigger.domain_event"), config: configByKind["trigger.domain_event"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("condition.keyword"), config: configByKind["condition.keyword"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("condition.conversation_state"), config: configByKind["condition.conversation_state"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("condition.contact_has_tag"), config: configByKind["condition.contact_has_tag"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("condition.expression"), config: configByKind["condition.expression"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("ai.reply"), config: configByKind["ai.reply"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("whatsapp.send_text"), config: configByKind["whatsapp.send_text"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("whatsapp.send_template"), config: configByKind["whatsapp.send_template"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("crm.capture_lead"), config: configByKind["crm.capture_lead"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("crm.update_lead"), config: configByKind["crm.update_lead"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("crm.add_contact_tag"), config: configByKind["crm.add_contact_tag"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("crm.remove_contact_tag"), config: configByKind["crm.remove_contact_tag"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("booking.create_request"), config: configByKind["booking.create_request"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("booking.update_request"), config: configByKind["booking.update_request"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("conversation.handover"), config: configByKind["conversation.handover"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("conversation.internal_note"), config: configByKind["conversation.internal_note"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("conversation.assign_agent"), config: configByKind["conversation.assign_agent"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("conversation.notify_team"), config: configByKind["conversation.notify_team"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("conversation.pause_ai"), config: configByKind["conversation.pause_ai"] }).strict(),
  z.object({ ...baseNode, kind: z.literal("conversation.end"), config: configByKind["conversation.end"] }).strict(),
]);

export const workflowEdgeSchema = z.object({
  id: z.string().min(1).max(140),
  source: z.string().min(1).max(64),
  target: z.string().min(1).max(64),
  sourceHandle: z.enum(["true", "false"]).optional().nullable(),
}).strict();

export const workflowDefinitionSchema = z.object({
  nodes: z.array(workflowNodeSchema).min(1).max(40),
  edges: z.array(workflowEdgeSchema).max(80),
}).strict();

export type WorkflowNode = z.infer<typeof workflowNodeSchema>;
export type WorkflowEdge = z.infer<typeof workflowEdgeSchema>;
export type WorkflowDefinition = z.infer<typeof workflowDefinitionSchema>;

export type WorkflowIssue = { code: string; message: string; nodeId?: string; edgeId?: string };

export function validateWorkflowDefinition(input: unknown): { definition: WorkflowDefinition | null; issues: WorkflowIssue[] } {
  const parsed = workflowDefinitionSchema.safeParse(input);
  if (!parsed.success) return { definition: null, issues: parsed.error.issues.map((issue) => ({ code: "invalid_definition", message: `${issue.path.join(".") || "Definition"}: ${issue.message}` })) };

  const definition = parsed.data;
  const issues: WorkflowIssue[] = [];
  const byId = new Map<string, WorkflowNode>();
  for (const node of definition.nodes) {
    if (byId.has(node.id)) issues.push({ code: "duplicate_node", nodeId: node.id, message: `Node ID “${node.id}” is used more than once.` });
    byId.set(node.id, node);
  }
  const triggers = definition.nodes.filter((node) => node.kind.startsWith("trigger."));
  if (triggers.length !== 1) issues.push({ code: "trigger_count", message: "Add exactly one incoming-message trigger." });

  const outgoing = new Map<string, WorkflowEdge[]>();
  const incoming = new Map<string, WorkflowEdge[]>();
  const edgeIds = new Set<string>();
  for (const edge of definition.edges) {
    if (edgeIds.has(edge.id)) issues.push({ code: "duplicate_edge", edgeId: edge.id, message: `Connection ID “${edge.id}” is used more than once.` });
    edgeIds.add(edge.id);
    if (!byId.has(edge.source) || !byId.has(edge.target)) {
      issues.push({ code: "invalid_edge", edgeId: edge.id, message: "Every connection must start and end at an existing node." });
      continue;
    }
    if (edge.source === edge.target) issues.push({ code: "self_loop", edgeId: edge.id, message: "A node cannot connect to itself." });
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge]);
    incoming.set(edge.target, [...(incoming.get(edge.target) ?? []), edge]);
  }

  for (const node of definition.nodes) {
    const outputs = outgoing.get(node.id) ?? [];
    const inputs = incoming.get(node.id) ?? [];
    if (node.kind.startsWith("trigger.") && inputs.length) issues.push({ code: "trigger_has_input", nodeId: node.id, message: "The trigger must be the first node." });
    if (node.kind.startsWith("condition.")) {
      const handles = new Set(outputs.map((edge) => edge.sourceHandle));
      if (outputs.length !== 2 || !handles.has("true") || !handles.has("false")) issues.push({ code: "condition_branches", nodeId: node.id, message: "Connect both the true and false paths." });
    } else if (node.kind === "conversation.end" || node.kind === "conversation.handover" || node.kind === "conversation.pause_ai") {
      if (outputs.length) issues.push({ code: "terminal_has_output", nodeId: node.id, message: "This terminal action cannot have an outgoing connection." });
    } else if (outputs.length !== 1) {
      issues.push({ code: "node_output", nodeId: node.id, message: "Connect this node to exactly one next step." });
    } else if (outputs[0].sourceHandle) {
      issues.push({ code: "unexpected_branch", nodeId: node.id, message: "Only condition nodes can have true or false connections." });
    }
  }

  if (triggers.length === 1) {
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const walk = (id: string) => {
      if (visiting.has(id)) {
        issues.push({ code: "cycle", nodeId: id, message: "Loops are not supported. Remove the cycle before publishing." });
        return;
      }
      if (visited.has(id)) return;
      visiting.add(id);
      for (const edge of outgoing.get(id) ?? []) if (byId.has(edge.target)) walk(edge.target);
      visiting.delete(id);
      visited.add(id);
    };
    walk(triggers[0].id);
    for (const node of definition.nodes) if (!visited.has(node.id)) issues.push({ code: "unreachable_node", nodeId: node.id, message: "This node is not reachable from the trigger." });
  }
  return { definition, issues };
}

export function nextWorkflowNode(definition: WorkflowDefinition, sourceId: string, branch?: "true" | "false") {
  const edge = definition.edges.find((candidate) => candidate.source === sourceId && (branch ? candidate.sourceHandle === branch : !candidate.sourceHandle));
  return edge?.target;
}
