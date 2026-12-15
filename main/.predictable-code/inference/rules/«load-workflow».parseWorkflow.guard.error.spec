rule "«load-workflow»_parseWorkflow_guard_error"
  tier: pure
  effect: pure
  given:
  when: init == null
  then:
    throw "Error"
  examples:
    example "guard trips":
      inputs:
      expected: error "Error"