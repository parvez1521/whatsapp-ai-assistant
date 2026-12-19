export const DOMAIN_EVENT_LIMITS = {
  maximumWorkflowDepth: 6,
  maximumExecutionsPerOrigin: 12,
  maximumRepeatedWorkflowExecutions: 1,
  maximumActionsPerExecution: 40,
  maximumStateTransitionsPerOrigin: 12,
} as const;

export function detectDomainEventLoop(input: { workflowId: string; workflowPath: string[]; workflowDepth: number; transitionCount: number; originExecutionCount: number; workflowExecutionCount: number }) {
  if (input.workflowPath.includes(input.workflowId)) return "This workflow already appears in the originating event chain.";
  if (input.workflowDepth >= DOMAIN_EVENT_LIMITS.maximumWorkflowDepth) return "The originating event reached the maximum workflow depth.";
  if (input.transitionCount >= DOMAIN_EVENT_LIMITS.maximumStateTransitionsPerOrigin) return "The originating event reached the maximum repeated state transitions.";
  if (input.originExecutionCount >= DOMAIN_EVENT_LIMITS.maximumExecutionsPerOrigin) return "The originating event reached the maximum workflow execution count.";
  if (input.workflowExecutionCount >= DOMAIN_EVENT_LIMITS.maximumRepeatedWorkflowExecutions) return "This workflow already ran for the originating event.";
  return null;
}
