import { validateWorkflowDefinition, nextWorkflowNode, type WorkflowDefinition } from "@/lib/automation/schemas/workflow.schema";

export type SimulationStep = { nodeId: string; label: string; kind: string; status: "passed" | "skipped"; detail: string };

export async function simulateWorkflow(input: {
  definition: unknown;
  message: string;
  generateReply: () => Promise<{ replyText: string; sources: Array<{ id: string; title: string; sourceType: string; score?: number }> }>;
}) {
  const validation = validateWorkflowDefinition(input.definition);
  if (!validation.definition || validation.issues.length) throw new Error(validation.issues.map((issue) => issue.message).join(" ") || "Workflow is invalid.");
  const definition: WorkflowDefinition = validation.definition;
  const byId = new Map(definition.nodes.map((node) => [node.id, node]));
  const trigger = definition.nodes.find((node) => node.kind.startsWith("trigger."))!;
  if (trigger.kind === "trigger.domain_event") {
    return { triggered: false, steps: [{ nodeId: trigger.id, label: trigger.label, kind: trigger.kind, status: "skipped" as const, detail: "Domain events are dispatched from committed records by the background worker; this message simulator cannot fabricate one." }], reply: null, knowledgeSources: [] };
  }
  if (trigger.kind !== "trigger.incoming_message") throw new Error("Workflow trigger is unsupported by this simulator.");
  const triggerKeyword = trigger.config.keyword?.trim();
  const steps: SimulationStep[] = [];
  let reply: string | null = null;
  let knowledgeSources: Array<{ id: string; title: string; sourceType: string; score?: number }> = [];
  let nodeId: string | undefined = trigger.id;
  if (triggerKeyword && !input.message.toLocaleLowerCase().includes(triggerKeyword.toLocaleLowerCase())) {
    return { triggered: false, steps: [{ nodeId: trigger.id, label: trigger.label, kind: trigger.kind, status: "skipped" as const, detail: "The message did not match the trigger keyword." }], reply, knowledgeSources };
  }

  for (let count = 0; nodeId && count < 40; count += 1) {
    const node = byId.get(nodeId);
    if (!node) break;
    let branch: "true" | "false" | undefined;
    const status: SimulationStep["status"] = "passed";
    let detail = "Step simulated.";
    switch (node.kind) {
      case "trigger.incoming_message": detail = "Incoming WhatsApp message matched."; break;
      case "trigger.domain_event": detail = "Domain event triggers are not simulated from customer messages."; break;
      case "condition.keyword": {
        const matches = input.message.toLocaleLowerCase().includes(node.config.keyword.toLocaleLowerCase());
        branch = matches ? "true" : "false";
        detail = matches ? `Matched “${node.config.keyword}”.` : `Did not match “${node.config.keyword}”.`;
        break;
      }
      case "condition.conversation_state": {
        branch = "false";
        detail = `Sample simulation assumes “${node.config.field.replaceAll("_", " ")}" is not present. Live runs evaluate this from the tenant conversation.`;
        break;
      }
      case "condition.contact_has_tag": {
        branch = "false";
        detail = "Sample simulation assumes the contact does not have this business tag. Live execution checks the tenant-scoped contact-tag assignment.";
        break;
      }
      case "ai.reply": {
        const generated = await input.generateReply();
        reply = generated.replyText;
        knowledgeSources = generated.sources;
        detail = generated.sources.length ? `Generated a reply using ${generated.sources.length} business source(s).` : "Generated a reply using the current business configuration.";
        break;
      }
      case "whatsapp.send_text": reply = node.config.text.replaceAll("{{message}}", input.message).slice(0, 4096); detail = "Would queue this text through the WhatsApp outbox."; break;
      case "whatsapp.send_template": detail = `Would validate template ${node.config.templateId} (APPROVED + customer opt-in) and queue it through the WhatsApp outbox.`; break;
      case "crm.capture_lead": detail = "Would create or update the current conversation’s lead; no production record is changed in simulation."; break;
      case "crm.update_lead": detail = "Would update the current conversation’s latest lead; no production record is changed in simulation."; break;
      case "crm.add_contact_tag": detail = "Would add this business tag to the current contact; no production record is changed in simulation."; break;
      case "crm.remove_contact_tag": detail = "Would remove this business tag from the current contact; no production record is changed in simulation."; break;
      case "conversation.internal_note": detail = "Would add a private team note to the conversation; it is never sent to the customer and no production record is changed in simulation."; break;
      case "conversation.assign_agent": detail = "Would assign this conversation to the selected team agent; no production record is changed in simulation."; break;
      case "conversation.notify_team": detail = `Would notify ${node.config.audience === "ALL_MEMBERS" ? "all team members" : "owners and admins"}; no production record is changed in simulation.`; break;
      case "booking.create_request": detail = "Would create or update a pending booking request for staff confirmation; no appointment is confirmed and no production record is changed."; break;
      case "booking.update_request": detail = "Would update the current conversation’s booking request; no appointment is confirmed and no production record is changed."; break;
      case "conversation.handover": detail = "Would pause automated replies and request staff follow-up."; break;
      case "conversation.pause_ai": detail = "Would pause AI replies for this conversation."; break;
      case "conversation.end": detail = "Workflow simulation ended."; break;
    }
    steps.push({ nodeId: node.id, label: node.label, kind: node.kind, status, detail });
    if (node.kind === "conversation.end" || node.kind === "conversation.handover" || node.kind === "conversation.pause_ai") break;
    nodeId = nextWorkflowNode(definition, node.id, branch);
  }
  return { triggered: true, steps, reply, knowledgeSources };
}
