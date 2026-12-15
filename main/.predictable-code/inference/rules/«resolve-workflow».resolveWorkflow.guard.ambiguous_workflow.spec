rule "«resolve-workflow»_resolveWorkflow_guard_ambiguous_workflow"
  tier: pure
  effect: pure
  given:
  when: candidates.length > 1
  then:
    throw "ambiguous workflow"
  examples:
    example "guard trips":
      inputs:
      expected: error "ambiguous workflow"