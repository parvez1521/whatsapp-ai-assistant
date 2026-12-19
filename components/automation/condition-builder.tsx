"use client";

import { useMemo } from "react";
import { conditionExpressionSchema, conditionFields, conditionFieldDefinitions, type ConditionExpression, type ConditionField, type ConditionOperator } from "@/lib/automation/conditions";
import { Button } from "@/components/ui/button";

const fieldLabels = Object.fromEntries(Object.entries(conditionFieldDefinitions).map(([key, definition]) => [key, definition.label])) as Record<ConditionField, string>;

const operators = [
  ["equals", "equals"], ["not_equals", "does not equal"], ["contains", "contains"],
  ["not_contains", "does not contain"], ["includes", "includes"], ["excludes", "excludes"],
  ["exists", "exists"], ["not_exists", "does not exist"], ["greater_than", "greater than"],
  ["greater_than_or_equal", "at least"], ["less_than", "less than"],
] as const;
const operatorLabels = Object.fromEntries(operators) as Record<ConditionOperator, string>;
const statuses: Partial<Record<ConditionField, string[]>> = {
  lead_status: ["NEW", "CONTACTED", "CLOSED"],
  booking_status: ["NEW", "CONTACTED", "CONFIRMED", "CLOSED"],
  customer_language: ["en", "hi", "hinglish"],
  message_type: ["text", "image", "audio", "video", "document", "interactive"],
};

function defaultValue(field: ConditionField): string | number | boolean {
  const type = conditionFieldDefinitions[field].valueType;
  return type === "boolean" ? true : type === "number" ? 0.5 : statuses[field]?.[0] ?? "";
}
function ruleFor(field: ConditionField): ConditionExpression { return { field, operator: "equals", value: defaultValue(field) }; }
function groupFor(op: "AND" | "OR"): ConditionExpression {
  return { op, children: [ruleFor("contact_exists")] };
}
function updateAt(expression: ConditionExpression, path: number[], update: (node: ConditionExpression) => ConditionExpression): ConditionExpression {
  if (!path.length) return update(expression);
  if ("field" in expression) return expression;
  return { ...expression, children: expression.children.map((child, index) => index === path[0] ? updateAt(child, path.slice(1), update) : child) };
}
function preview(node: ConditionExpression): string {
  if ("field" in node) return fieldLabels[node.field];
  return `(${node.children.map(preview).join(node.op === "AND" ? " AND " : " OR ")})`;
}

function RuleEditor({ node, path, onChange, onRemove, canRemove }: {
  node: Extract<ConditionExpression, { field: ConditionField }>;
  path: number[];
  onChange: (path: number[], node: ConditionExpression) => void;
  onRemove: (path: number[]) => void;
  canRemove: boolean;
}) {
  const allowedOperators = conditionFieldDefinitions[node.field].operators.map((operator) => [operator, operatorLabels[operator]] as const);
  const valueType = conditionFieldDefinitions[node.field].valueType;
  const valueControl = node.operator === "exists" || node.operator === "not_exists" ? null
    : valueType === "boolean" ? <select aria-label="Expected value" value={String(node.value ?? true)} onChange={(event) => onChange(path, { ...node, value: event.target.value === "true" })} className="h-9 min-w-24 rounded-md border bg-white px-2 text-sm"><option value="true">Yes</option><option value="false">No</option></select>
    : statuses[node.field] ? <select aria-label="Expected value" value={String(node.value ?? statuses[node.field]![0])} onChange={(event) => onChange(path, { ...node, value: event.target.value })} className="h-9 min-w-24 rounded-md border bg-white px-2 text-sm">{statuses[node.field]!.map((value) => <option key={value} value={value}>{value}</option>)}</select>
    : <input aria-label="Expected value" type={valueType === "number" ? "number" : "text"} min={valueType === "number" ? 0 : undefined} max={valueType === "number" ? 1 : undefined} step={valueType === "number" ? 0.01 : undefined} value={String(node.value ?? "")} onChange={(event) => onChange(path, { ...node, value: valueType === "number" ? Number(event.target.value) : event.target.value })} className="h-9 w-full min-w-0 rounded-md border bg-white px-2 text-sm" />;

  return <div className="grid min-w-0 gap-2 rounded-lg border border-slate-200 bg-white p-2">
    <select aria-label="Condition field" value={node.field} onChange={(event) => onChange(path, ruleFor(event.target.value as ConditionField))} className="h-9 w-full min-w-0 rounded-md border bg-white px-2 text-sm">
      {conditionFields.map((field) => <option key={field} value={field}>{fieldLabels[field]}</option>)}
    </select>
    <select aria-label="Condition operator" value={node.operator} onChange={(event) => {
      const operator = event.target.value as ConditionOperator;
      onChange(path, { ...node, operator, ...(operator === "exists" || operator === "not_exists" ? { value: undefined } : { value: node.value ?? defaultValue(node.field) }) });
    }} className="h-9 w-full min-w-0 rounded-md border bg-white px-2 text-sm">
      {allowedOperators.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    {valueControl}
    <Button type="button" size="sm" variant="ghost" className="justify-self-end" aria-label="Remove condition" disabled={!canRemove} onClick={() => onRemove(path)}>Remove</Button>
  </div>;
}

function GroupEditor({ node, path, depth, onChange, onRemove, canRemove }: {
  node: Extract<ConditionExpression, { op: "AND" | "OR" }>;
  path: number[];
  depth: number;
  onChange: (path: number[], node: ConditionExpression) => void;
  onRemove: (path: number[]) => void;
  canRemove: boolean;
}) {
  const canAdd = node.children.length < 8;
  const canNest = depth < 3 && node.children.length < 8;
  return <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3" style={{ marginLeft: Math.min(depth, 3) * 4 }} aria-label={`${node.op} condition group, level ${depth + 1}`}>
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs text-slate-500">Match</span>
      <select aria-label="Group operator" value={node.op} onChange={(event) => onChange(path, { ...node, op: event.target.value as "AND" | "OR" })} className="h-9 rounded-md border bg-white px-2 text-sm font-semibold">
        <option value="AND">ALL (AND)</option><option value="OR">ANY (OR)</option>
      </select>
      <span className="text-xs text-slate-500">of these conditions</span>
      {path.length > 0 && <Button type="button" size="sm" variant="ghost" className="ml-auto" disabled={!canRemove} onClick={() => onRemove(path)}>Remove group</Button>}
    </div>
    {node.children.map((child, index) => {
      const childPath = [...path, index];
      return "field" in child
        ? <RuleEditor key={childPath.join(".")} node={child} path={childPath} onChange={onChange} onRemove={onRemove} canRemove={node.children.length > 1} />
        : <GroupEditor key={childPath.join(".")} node={child} path={childPath} depth={depth + 1} onChange={onChange} onRemove={onRemove} canRemove={node.children.length > 1} />;
    })}
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={!canAdd} onClick={() => onChange(path, { ...node, children: [...node.children, ruleFor("contact_exists")] })}>Add condition</Button>
      <Button type="button" size="sm" variant="outline" disabled={!canNest} onClick={() => onChange(path, { ...node, children: [...node.children, groupFor("AND")] })}>Add AND group</Button>
      <Button type="button" size="sm" variant="outline" disabled={!canNest} onClick={() => onChange(path, { ...node, children: [...node.children, groupFor("OR")] })}>Add OR group</Button>
    </div>
  </section>;
}

export function ConditionBuilder({ expression, onChange }: { expression: ConditionExpression; onChange: (expression: ConditionExpression) => void }) {
  const validation = useMemo(() => conditionExpressionSchema.safeParse(expression), [expression]);
  const root = "field" in expression ? { op: "AND" as const, children: [expression] } : expression;
  function change(path: number[], next: ConditionExpression) { onChange(updateAt(root, path, () => next)); }
  function remove(path: number[]) {
    if (!path.length) return;
    const parentPath = path.slice(0, -1);
    const index = path[path.length - 1];
    const parent = updateAt(root, parentPath, (group) => "field" in group ? group : ({ ...group, children: group.children.filter((_, childIndex) => childIndex !== index) }));
    onChange(parent);
  }
  return <div className="space-y-3">
    <GroupEditor node={root} path={[]} depth={0} onChange={change} onRemove={remove} canRemove={false} />
    <div className="rounded-lg border bg-white p-3 text-xs"><span className="font-semibold">Preview:</span> <span className="text-slate-600">{preview(root)}</span></div>
    {validation.success ? <p className="text-xs text-emerald-700">Condition structure is valid. Runtime values that are unavailable safely evaluate as no match.</p> : <p role="alert" className="text-xs text-red-700">{validation.error.issues[0]?.message ?? "Condition needs attention."}</p>}
    <p className="text-xs leading-5 text-slate-500">Groups support up to four levels and eight children per group. Some context fields remain unavailable until the runtime source is configured.</p>
  </div>;
}
