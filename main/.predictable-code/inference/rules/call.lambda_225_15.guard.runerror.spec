rule "call_lambda_225_15_guard_runerror"
  tier: pure
  effect: pure
  given:
  when: agentCalls > maxAgents
  then:
    throw "RunError"
  examples:
    example "guard trips":
      inputs:
      expected: error "RunError"