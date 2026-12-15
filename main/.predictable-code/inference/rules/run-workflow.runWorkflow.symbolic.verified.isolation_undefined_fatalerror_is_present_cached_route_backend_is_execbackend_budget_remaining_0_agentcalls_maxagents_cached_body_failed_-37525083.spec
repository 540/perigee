rule "run-workflow_runWorkflow_ensures_isolation_undefined_fatalerror_is_present_cached_route_backend_is_execbackend_budget_remaining_0_agentcalls_maxagents_cached_body_failed_error_is_backenderror"
  tier: pure
  effect: pure
  given:
  when: call precondition "isolation != undefined || fatalError is present || (!(cached) && !(route.backend is ExecBackend) && budget.remaining() == 0) || agentCalls > maxAgents || cached || >=body failed> || error is BackendError"
  then:
  contracts:
    pre: call ensures "isolation != undefined || fatalError is present || (!(cached) && !(route.backend is ExecBackend) && budget.remaining() == 0) || agentCalls > maxAgents || cached || >=body failed> || error is BackendError"
  examples: