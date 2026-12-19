import { z } from "zod";

export const conditionFieldDefinitions = {
  customer_name: { label: "Customer name", group: "Customer", valueType: "string", operators: ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists"] },
  customer_language: { label: "Customer language", group: "Customer", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  language_confidence: { label: "Language confidence", group: "Customer", valueType: "number", operators: ["equals", "not_equals", "greater_than", "greater_than_or_equal", "less_than", "exists", "not_exists"] },
  customer_phone_available: { label: "Phone available", group: "Customer", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  contact_exists: { label: "Contact exists", group: "Customer", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  contact_has_tag: { label: "Contact has any tag", group: "Customer", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  contact_tags: { label: "Contact tags", group: "Customer", valueType: "string_array", operators: ["includes", "excludes", "exists", "not_exists"] },
  conversation_status: { label: "Conversation status", group: "Conversation", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  domain_event_type: { label: "Domain event type", group: "Event", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  domain_event_source: { label: "Event source kind", group: "Event", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  domain_event_source_type: { label: "Event source record", group: "Event", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  conversation_assigned: { label: "Conversation assigned", group: "Conversation", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  whatsapp_channel: { label: "WhatsApp channel configured", group: "Conversation", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  message_type: { label: "Message type", group: "Conversation", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  human_takeover: { label: "Human takeover active", group: "Conversation", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  ai_enabled: { label: "AI replies enabled", group: "Conversation", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  lead_status: { label: "Lead status", group: "Lead", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  lead_category: { label: "Enquiry category", group: "Lead", valueType: "string", operators: ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists"] },
  booking_status: { label: "Booking status", group: "Booking", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  booking_date: { label: "Requested date", group: "Booking", valueType: "string", operators: ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists"] },
  booking_service: { label: "Requested service", group: "Booking", valueType: "string", operators: ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists"] },
  business_is_open: { label: "Business is open now", group: "Business", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  business_operating_hours: { label: "Business is open now", group: "Business", valueType: "boolean", operators: ["equals", "not_equals", "exists", "not_exists"] },
  business_timezone: { label: "Business timezone", group: "Business", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  business_local_datetime: { label: "Current local date and time", group: "Business", valueType: "string", operators: ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists"] },
  business_local_time: { label: "Current local time", group: "Business", valueType: "string", operators: ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists"] },
  business_day_of_week: { label: "Business day of week", group: "Business", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  business_local_date_time: { label: "Current local date and time", group: "Business", valueType: "string", operators: ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists"] },
  ai_intent: { label: "AI intent", group: "AI", valueType: "string", operators: ["equals", "not_equals", "exists", "not_exists"] },
  intent_confidence: { label: "Intent confidence", group: "AI", valueType: "number", operators: ["equals", "not_equals", "greater_than", "greater_than_or_equal", "less_than", "exists", "not_exists"] },
  response_confidence: { label: "Model-reported response confidence", group: "AI", valueType: "number", operators: ["equals", "not_equals", "greater_than", "greater_than_or_equal", "less_than", "exists", "not_exists"] },
  knowledge_retrieval_confidence: { label: "Knowledge retrieval confidence", group: "AI", valueType: "number", operators: ["equals", "not_equals", "greater_than", "greater_than_or_equal", "less_than", "exists", "not_exists"] },
  knowledge_confidence: { label: "Knowledge retrieval confidence (legacy)", group: "AI", valueType: "number", operators: ["equals", "not_equals", "greater_than", "greater_than_or_equal", "less_than", "exists", "not_exists"] },
} as const;

export type ConditionField = keyof typeof conditionFieldDefinitions;
export const conditionFields = Object.keys(conditionFieldDefinitions) as ConditionField[];
export type ConditionValue = string | number | boolean | string[] | null;
export type ConditionOperator = "equals" | "not_equals" | "contains" | "not_contains" | "exists" | "not_exists" | "greater_than" | "greater_than_or_equal" | "less_than" | "includes" | "excludes";
export type ConditionExpression = { op: "AND" | "OR"; children: readonly ConditionExpression[] } | { field: ConditionField; operator: ConditionOperator; value?: string | number | boolean };

const valueSchema = z.union([z.string().trim().min(1).max(120), z.number().finite().min(0).max(1), z.boolean()]);
const ruleSchema = z.object({
  field: z.enum(conditionFields as [ConditionField, ...ConditionField[]]),
  operator: z.enum(["equals", "not_equals", "contains", "not_contains", "exists", "not_exists", "greater_than", "greater_than_or_equal", "less_than", "includes", "excludes"]),
  value: valueSchema.optional(),
}).strict().superRefine((rule, ctx) => {
  const definition = conditionFieldDefinitions[rule.field];
  if (!definition.operators.includes(rule.operator as never)) ctx.addIssue({ code: "custom", path: ["operator"], message: `${rule.operator} is not supported for ${definition.label}.` });
  const existence = rule.operator === "exists" || rule.operator === "not_exists";
  if (existence && rule.value !== undefined) ctx.addIssue({ code: "custom", path: ["value"], message: "Existence checks do not accept a value." });
  if (!existence && rule.value === undefined) ctx.addIssue({ code: "custom", path: ["value"], message: "This operator requires a value." });
  if (definition.valueType === "boolean" && !existence && typeof rule.value !== "boolean") ctx.addIssue({ code: "custom", path: ["value"], message: "This field requires yes or no." });
  if (definition.valueType === "number" && !existence && typeof rule.value !== "number") ctx.addIssue({ code: "custom", path: ["value"], message: "This field requires a number from 0 to 1." });
  if ((definition.valueType === "string" || definition.valueType === "string_array") && !existence && typeof rule.value !== "string") ctx.addIssue({ code: "custom", path: ["value"], message: "This field requires text." });
});

const expressionSchema: z.ZodType<ConditionExpression> = z.lazy(() => z.union([
  ruleSchema as z.ZodType<ConditionExpression>,
  z.object({ op: z.enum(["AND", "OR"]), children: z.array(expressionSchema).min(1).max(8) }).strict(),
]));
export const conditionExpressionSchema = expressionSchema.superRefine((expression, ctx) => {
  function visit(node: ConditionExpression, depth: number, path: Array<string | number>) {
    if ("field" in node) return;
    if (depth >= 4) ctx.addIssue({ code: "custom", path, message: "Condition groups may be nested at most four levels." });
    node.children.forEach((child, index) => visit(child, depth + 1, [...path, "children", index]));
  }
  visit(expression, 0, []);
});

export type ConditionContext = Partial<Record<ConditionField, ConditionValue>>;
export type ConditionOutcome = boolean | "unknown";
export type ConditionEvaluation = { result: boolean; outcome: ConditionOutcome; trace: Array<{ path: string; kind: "group" | "rule"; operator: string; field?: ConditionField; value?: ConditionValue; expected?: string | number | boolean; result: ConditionOutcome }> };

export function evaluateConditionExpression(expression: ConditionExpression, context: ConditionContext): ConditionEvaluation {
  const trace: ConditionEvaluation["trace"] = [];
  function evaluate(node: ConditionExpression, path: string): ConditionOutcome {
    if ("field" in node) {
      if (!Object.hasOwn(context, node.field)) {
        trace.push({ path, kind: "rule", operator: node.operator, field: node.field, expected: node.value, result: "unknown" });
        return "unknown";
      }
      const actual = context[node.field] ?? null;
      let result: boolean;
      switch (node.operator) {
        case "exists": result = actual !== null; break;
        case "not_exists": result = actual === null; break;
        case "equals": result = actual !== null && actual === node.value; break;
        case "not_equals": result = actual !== null && actual !== node.value; break;
        case "contains": result = typeof actual === "string" && typeof node.value === "string" && actual.toLocaleLowerCase().includes(node.value.toLocaleLowerCase()); break;
        case "not_contains": result = typeof actual === "string" && typeof node.value === "string" && !actual.toLocaleLowerCase().includes(node.value.toLocaleLowerCase()); break;
        case "greater_than": result = typeof actual === "number" && typeof node.value === "number" && actual > node.value; break;
        case "greater_than_or_equal": result = typeof actual === "number" && typeof node.value === "number" && actual >= node.value; break;
        case "less_than": result = typeof actual === "number" && typeof node.value === "number" && actual < node.value; break;
        case "includes": result = Array.isArray(actual) ? actual.includes(String(node.value)) : typeof actual === "string" && typeof node.value === "string" && actual.includes(node.value); break;
        case "excludes": result = Array.isArray(actual) ? !actual.includes(String(node.value)) : typeof actual === "string" && typeof node.value === "string" && !actual.includes(node.value); break;
      }
      trace.push({ path, kind: "rule", operator: node.operator, field: node.field, value: actual, expected: node.value, result });
      return result;
    }
    const results = node.children.map((child, index) => evaluate(child, `${path}.${index}`));
    const result: ConditionOutcome = node.op === "AND"
      ? results.includes(false) ? false : results.includes("unknown") ? "unknown" : true
      : results.includes(true) ? true : results.includes("unknown") ? "unknown" : false;
    trace.push({ path, kind: "group", operator: node.op, result });
    return result;
  }
  const outcome = evaluate(expression, "0");
  return { result: outcome === true, outcome, trace };
}
