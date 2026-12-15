rule "«run-workflow»_nestedWorkflow_guard_unsupported"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "unsupported"
  examples:
    example "guard trips":
      inputs:
      expected: error "unsupported"