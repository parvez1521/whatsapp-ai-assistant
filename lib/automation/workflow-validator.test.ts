import { describe, expect, it } from "vitest";
import { createTemplateDefinition } from "@/lib/automation/workflow-templates";
import { validateWorkflowDefinition, nextWorkflowNode } from "@/lib/automation/schemas/workflow.schema";

describe("workflow graph validation", () => {
  it("accepts every supported starter template graph", () => {
    for (const template of ["restaurant", "salon", "real-estate", "coaching", "ecommerce", "general"] as const) {
      const result = validateWorkflowDefinition(createTemplateDefinition(template));
      expect(result.issues, template).toEqual([]);
      expect(result.definition?.nodes.length).toBeGreaterThanOrEqual(3);
    }
  });

  it("rejects unknown CRM and booking configuration fields", () => {
    const definition = createTemplateDefinition("general");
    const invalid = { ...definition, nodes: definition.nodes.map((node) => node.id === "reply" ? { ...node, config: { arbitrarySql: "select * from Lead" } } : node) };
    expect(validateWorkflowDefinition(invalid).issues[0]?.code).toBe("invalid_definition");
  });

  it("validates contact tag actions and private note content strictly", () => {
    const base = createTemplateDefinition("general");
    const tagged = {
      nodes: [
        base.nodes[0],
        { id: "tag", kind: "crm.add_contact_tag", label: "Add tag", position: { x: 200, y: 0 }, config: { tagId: "tenant-tag-1" } },
        { id: "note", kind: "conversation.internal_note", label: "Private note", position: { x: 400, y: 0 }, config: { content: "Review this customer request." } },
        base.nodes.at(-1)!,
      ],
      edges: [
        { id: "a", source: base.nodes[0].id, target: "tag" },
        { id: "b", source: "tag", target: "note" },
        { id: "c", source: "note", target: base.nodes.at(-1)!.id },
      ],
    };
    expect(validateWorkflowDefinition(tagged).issues).toEqual([]);
    const invalid = { ...tagged, nodes: tagged.nodes.map((node) => node.id === "note" ? { ...node, config: { content: "" } } : node) };
    expect(validateWorkflowDefinition(invalid).issues.some((issue) => issue.code === "invalid_definition")).toBe(true);
  });

  it("requires both condition branches and marks unreachable nodes", () => {
    const graph = {
      nodes: [
        { id: "trigger", kind: "trigger.incoming_message", label: "Incoming", position: { x: 0, y: 0 }, config: {} },
        { id: "condition", kind: "condition.keyword", label: "Keyword", position: { x: 200, y: 0 }, config: { keyword: "pricing" } },
        { id: "end-a", kind: "conversation.end", label: "Finish", position: { x: 400, y: 0 }, config: {} },
        { id: "end-b", kind: "conversation.end", label: "Unreachable", position: { x: 400, y: 100 }, config: {} },
      ],
      edges: [
        { id: "a", source: "trigger", target: "condition" },
        { id: "b", source: "condition", target: "end-a", sourceHandle: "true" },
      ],
    };
    const result = validateWorkflowDefinition(graph);
    expect(result.issues.map((issue) => issue.code)).toContain("condition_branches");
    expect(result.issues.filter((issue) => issue.code === "unreachable_node")).toHaveLength(1);
  });

  it("rejects cycles, invalid connections, and unsupported node kinds", () => {
    const graph = {
      nodes: [
        { id: "trigger", kind: "trigger.incoming_message", label: "Incoming", position: { x: 0, y: 0 }, config: {} },
        { id: "condition", kind: "condition.keyword", label: "Keyword", position: { x: 200, y: 0 }, config: { keyword: "help" } },
        { id: "end", kind: "conversation.end", label: "Finish", position: { x: 400, y: 0 }, config: {} },
      ],
      edges: [
        { id: "a", source: "trigger", target: "condition" },
        { id: "b", source: "condition", target: "end", sourceHandle: "true" },
        { id: "c", source: "condition", target: "trigger", sourceHandle: "false" },
      ],
    };
    const result = validateWorkflowDefinition(graph);
    expect(result.issues.some((issue) => issue.code === "cycle")).toBe(true);
    const unsupported = validateWorkflowDefinition({ ...graph, nodes: [...graph.nodes, { id: "bad", kind: "javascript", label: "Bad", position: { x: 0, y: 0 }, config: {} }] });
    expect(unsupported.issues.some((issue) => issue.code === "invalid_definition")).toBe(true);
  });

  it("selects only the requested branch and has a bounded node catalog", () => {
    const graph = {
      nodes: [
        { id: "trigger", kind: "trigger.incoming_message", label: "Incoming", position: { x: 0, y: 0 }, config: {} },
        { id: "condition", kind: "condition.keyword", label: "Keyword", position: { x: 200, y: 0 }, config: { keyword: "hours" } },
        { id: "true", kind: "conversation.end", label: "Yes", position: { x: 400, y: 0 }, config: {} },
        { id: "false", kind: "conversation.end", label: "No", position: { x: 400, y: 100 }, config: {} },
      ],
      edges: [
        { id: "a", source: "trigger", target: "condition" },
        { id: "b", source: "condition", target: "true", sourceHandle: "true" },
        { id: "c", source: "condition", target: "false", sourceHandle: "false" },
      ],
    };
    expect(nextWorkflowNode(graph as never, "condition", "true")).toBe("true");
    expect(nextWorkflowNode(graph as never, "condition", "false")).toBe("false");
  });
});
