rule "«run-workflow»_runWorkflow_guard_runerror"
  tier: pure
  effect: pure
  given:
  when: usageLimitReached == true
  then:
    throw "RunError"
  examples:
    example "guard trips":
      inputs:
      expected: error "RunError"