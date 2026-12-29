rule "opencodeCliBackend_run_inherits_«opencode-cli-backend»_agentDefinition_backenderror"
  tier: pure
  effect: pure
  given:
  when: call agentDefinition_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits «opencode-cli-backend».agentDefinition guard":
      inputs:
      expected: error "BackendError"