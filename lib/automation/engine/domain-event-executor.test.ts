import { describe, expect, it } from "vitest";
import { detectDomainEventLoop, DOMAIN_EVENT_LIMITS } from "@/lib/automation/events/loop-guard";

const safeCounts = { originExecutionCount: 1, workflowExecutionCount: 0 };

describe("domain workflow causal loop guard", () => {
  it("stops a direct self-trigger while allowing an unrelated workflow", () => {
    expect(detectDomainEventLoop({ workflowId: "workflow-a", workflowPath: ["workflow-a"], workflowDepth: 1, transitionCount: 1, ...safeCounts })).toContain("already appears");
    expect(detectDomainEventLoop({ workflowId: "workflow-b", workflowPath: ["workflow-a"], workflowDepth: 1, transitionCount: 1, ...safeCounts })).toBeNull();
  });

  it("stops a two-workflow circular chain on its return to the first workflow", () => {
    const chainAfterA = { workflowPath: ["workflow-a"], workflowDepth: 1, transitionCount: 1, ...safeCounts };
    const chainAfterB = { workflowPath: [...chainAfterA.workflowPath, "workflow-b"], workflowDepth: 2, transitionCount: 2, ...safeCounts };
    expect(detectDomainEventLoop({ workflowId: "workflow-b", ...chainAfterA })).toBeNull();
    expect(detectDomainEventLoop({ workflowId: "workflow-a", ...chainAfterB })).toContain("already appears");
  });

  it("stops a three-workflow cycle at the first repeated workflow", () => {
    const path = ["workflow-a", "workflow-b", "workflow-c"];
    expect(detectDomainEventLoop({ workflowId: "workflow-d", workflowPath: path, workflowDepth: 3, transitionCount: 3, ...safeCounts })).toBeNull();
    expect(detectDomainEventLoop({ workflowId: "workflow-a", workflowPath: path, workflowDepth: 3, transitionCount: 3, ...safeCounts })).toContain("already appears");
  });

  it("applies conservative depth, event-count, repeat, and transition limits", () => {
    expect(detectDomainEventLoop({ workflowId: "a", workflowPath: [], workflowDepth: DOMAIN_EVENT_LIMITS.maximumWorkflowDepth, transitionCount: 0, ...safeCounts })).toContain("maximum workflow depth");
    expect(detectDomainEventLoop({ workflowId: "a", workflowPath: [], workflowDepth: 0, transitionCount: DOMAIN_EVENT_LIMITS.maximumStateTransitionsPerOrigin, ...safeCounts })).toContain("state transitions");
    expect(detectDomainEventLoop({ workflowId: "a", workflowPath: [], workflowDepth: 0, transitionCount: 0, ...safeCounts, originExecutionCount: DOMAIN_EVENT_LIMITS.maximumExecutionsPerOrigin })).toContain("execution count");
    expect(detectDomainEventLoop({ workflowId: "a", workflowPath: [], workflowDepth: 0, transitionCount: 0, ...safeCounts, workflowExecutionCount: DOMAIN_EVENT_LIMITS.maximumRepeatedWorkflowExecutions })).toContain("already ran");
  });

  it("does not treat human-origin work as a workflow loop", () => {
    expect(detectDomainEventLoop({ workflowId: "workflow-a", workflowPath: [], workflowDepth: 0, transitionCount: 0, originExecutionCount: 0, workflowExecutionCount: 0 })).toBeNull();
  });
});
