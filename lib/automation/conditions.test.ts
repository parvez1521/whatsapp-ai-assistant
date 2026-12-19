import { describe, expect, it } from "vitest";
import { conditionExpressionSchema, conditionFieldDefinitions, conditionFields, evaluateConditionExpression, type ConditionExpression } from "@/lib/automation/conditions";

const leaf = { field: "contact_exists", operator: "equals", value: true } as const;
describe("workflow condition expressions", () => {
  it("keeps every registered field/operator pair schema-valid with a compatible value shape", () => {
    for (const field of conditionFields) {
      const definition = conditionFieldDefinitions[field];
      for (const operator of definition.operators) {
        const value = operator === "exists" || operator === "not_exists" ? undefined
          : definition.valueType === "boolean" ? true
          : definition.valueType === "number" ? 0.5
          : "qa-value";
        const rule = { field, operator, ...(value === undefined ? {} : { value }) };
        expect(conditionExpressionSchema.safeParse(rule).success, `${field} ${operator}`).toBe(true);
      }
    }
  });

  it("rejects every registered field with an unregistered operator", () => {
    const allOperators = ["equals", "not_equals", "contains", "not_contains", "exists", "not_exists", "greater_than", "greater_than_or_equal", "less_than", "includes", "excludes"] as const;
    for (const field of conditionFields) {
      for (const operator of allOperators) {
        if (conditionFieldDefinitions[field].operators.includes(operator as never)) continue;
        expect(conditionExpressionSchema.safeParse({ field, operator, value: "x" }).success, `${field} ${operator}`).toBe(false);
      }
    }
  });

  it("evaluates all implemented operator semantics including arrays and numeric boundaries", () => {
    const outcomes: Array<[ConditionExpression, Record<string, string | number | boolean | string[]>, boolean]> = [
      [{ field: "customer_name", operator: "equals", value: "Mina" }, { customer_name: "Mina" }, true],
      [{ field: "customer_name", operator: "not_equals", value: "Mina" }, { customer_name: "Ari" }, true],
      [{ field: "customer_name", operator: "contains", value: "MIN" }, { customer_name: "Mina" }, true],
      [{ field: "customer_name", operator: "not_contains", value: "Max" }, { customer_name: "Mina" }, true],
      [{ field: "customer_language", operator: "exists" }, { customer_language: "en" }, true],
      [{ field: "customer_language", operator: "not_exists" }, { customer_language: null as never }, true],
      [{ field: "intent_confidence", operator: "greater_than", value: 0.5 }, { intent_confidence: 0.7 }, true],
      [{ field: "intent_confidence", operator: "greater_than_or_equal", value: 0.7 }, { intent_confidence: 0.7 }, true],
      [{ field: "intent_confidence", operator: "less_than", value: 0.8 }, { intent_confidence: 0.7 }, true],
      [{ field: "contact_tags", operator: "includes", value: "vip" }, { contact_tags: ["vip"] }, true],
      [{ field: "contact_tags", operator: "excludes", value: "vip" }, { contact_tags: ["new"] }, true],
    ];
    for (const [expression, context, expected] of outcomes) expect(evaluateConditionExpression(expression, context).result, JSON.stringify(expression)).toBe(expected);
  });

  it("evaluates nested AND/OR deterministically and records each branch", () => {
    const expression = { op: "AND", children: [leaf, { op: "OR", children: [
      { field: "lead_status", operator: "equals", value: "NEW" },
      { field: "knowledge_confidence", operator: "greater_than_or_equal", value: 0.75 },
    ] }] } satisfies ConditionExpression;
    const parsed = conditionExpressionSchema.parse(expression);
    const result = evaluateConditionExpression(parsed, { contact_exists: true, lead_status: "CONTACTED", knowledge_confidence: 0.82 });
    expect(result.result).toBe(true);
    expect(result.trace).toHaveLength(5);
    expect(result.trace.find((entry) => entry.path === "0.1")?.operator).toBe("OR");
  });

  it("treats missing fields safely and distinguishes absence from falsy values", () => {
    expect(evaluateConditionExpression({ field: "customer_language", operator: "exists" }, {}).outcome).toBe("unknown");
    expect(evaluateConditionExpression({ field: "customer_language", operator: "not_exists" }, {}).outcome).toBe("unknown");
    expect(evaluateConditionExpression({ field: "customer_language", operator: "not_exists" }, { customer_language: null }).result).toBe(true);
    expect(evaluateConditionExpression({ field: "ai_enabled", operator: "equals", value: false }, { ai_enabled: false }).result).toBe(true);
    expect(evaluateConditionExpression({ field: "customer_language", operator: "equals", value: "en" }, {}).result).toBe(false);
  });

  it("uses three-valued logic for nested groups", () => {
    const all = { op: "AND", children: [{ field: "customer_language", operator: "equals", value: "en" }, { field: "contact_exists", operator: "equals", value: false }] } as const;
    const any = { op: "OR", children: [{ field: "customer_language", operator: "equals", value: "en" }, { field: "contact_exists", operator: "equals", value: true }] } as const;
    expect(evaluateConditionExpression(all, { contact_exists: false }).outcome).toBe("unknown");
    expect(evaluateConditionExpression(any, { contact_exists: true }).outcome).toBe(true);
  });

  it("compares real confidence values and keeps missing confidence unknown", () => {
    const expression = { field: "intent_confidence", operator: "greater_than_or_equal", value: 0.75 } as const;
    expect(evaluateConditionExpression(expression, { intent_confidence: 0.91 }).outcome).toBe(true);
    expect(evaluateConditionExpression(expression, { intent_confidence: 0.4 }).outcome).toBe(false);
    expect(evaluateConditionExpression(expression, {}).outcome).toBe("unknown");
    expect(conditionExpressionSchema.safeParse({ field: "intent_confidence", operator: "greater_than", value: 1.2 }).success).toBe(false);
  });

  it("rejects incompatible field/operator combinations and preserves legacy expressions", () => {
    expect(conditionExpressionSchema.safeParse({ field: "customer_phone_available", operator: "contains", value: "yes" }).success).toBe(false);
    expect(conditionExpressionSchema.parse({ field: "knowledge_confidence", operator: "greater_than_or_equal", value: 0.7 })).toEqual({ field: "knowledge_confidence", operator: "greater_than_or_equal", value: 0.7 });
  });

  it("rejects invalid field operators, missing operands, empty groups, and excessive nesting", () => {
    expect(conditionExpressionSchema.safeParse({ field: "lead_status", operator: "greater_than_or_equal", value: 0.5 }).success).toBe(false);
    expect(conditionExpressionSchema.safeParse({ field: "lead_status", operator: "equals" }).success).toBe(false);
    expect(conditionExpressionSchema.safeParse({ op: "AND", children: [] }).success).toBe(false);
    const tooDeep = { op: "AND", children: [{ op: "AND", children: [{ op: "AND", children: [{ op: "AND", children: [{ op: "AND", children: [leaf] }] }] }] }] };
    expect(conditionExpressionSchema.safeParse(tooDeep).success).toBe(false);
    expect(conditionExpressionSchema.safeParse({ field: "lead_status", operator: "raw_sql", value: "DROP" }).success).toBe(false);
  });
});
