import type { WorkflowDefinition } from "@/lib/automation/schemas/workflow.schema";

export const workflowTemplates = [
  { id: "restaurant", name: "Restaurant enquiry", category: "Restaurants", description: "Answer menu, hours and location questions with your business knowledge." },
  { id: "salon", name: "Salon appointment request", category: "Salons", description: "Help customers describe the service and pass appointment requests to your team." },
  { id: "real-estate", name: "Real estate enquiry", category: "Real estate", description: "Qualify property questions and hand high intent enquiries to an agent." },
  { id: "coaching", name: "Coaching admissions", category: "Education", description: "Answer course questions using your knowledge base and invite staff follow-up." },
  { id: "ecommerce", name: "E-commerce support", category: "E-commerce", description: "Respond to common order and policy questions from approved business content." },
  { id: "general", name: "Business FAQ assistant", category: "General", description: "A simple AI receptionist that uses your business information." },
] as const;

export type WorkflowTemplateId = (typeof workflowTemplates)[number]["id"];

export function createTemplateDefinition(template: WorkflowTemplateId): WorkflowDefinition {
  const first = template === "salon"
    ? { id: "request", kind: "booking.create_request" as const, label: "Create appointment request", config: { serviceRequested: "Salon service" } }
    : template === "real-estate" || template === "coaching"
      ? { id: "lead", kind: "crm.capture_lead" as const, label: "Capture enquiry lead", config: { serviceNeeded: template === "real-estate" ? "Property enquiry" : "Course enquiry" } }
      : { id: "reply", kind: "ai.reply" as const, label: "Answer with AI", config: {} };
  const needsHandover = template === "salon" || template === "real-estate";
  const final = needsHandover
    ? { id: "handover", kind: "conversation.handover" as const, label: "Ask staff to confirm", config: {} }
    : { id: "finish", kind: "conversation.end" as const, label: "End workflow", config: {} };
  return {
    nodes: [
      { id: "incoming", kind: "trigger.incoming_message", label: "New WhatsApp message", position: { x: 80, y: 180 }, config: { keyword: "" } },
      { id: first.id, kind: first.kind, label: first.label, position: { x: 390, y: 180 }, config: first.config },
      { id: final.id, kind: final.kind, label: final.label, position: { x: 700, y: 180 }, config: final.config },
    ],
    edges: [
      { id: `incoming-${first.id}`, source: "incoming", target: first.id },
      { id: `${first.id}-${final.id}`, source: first.id, target: final.id },
    ],
  } as WorkflowDefinition;
}
