rule "«resolve-workflow»_resolveWorkflow_guard_workflow_not_found"
  tier: pure
  effect: pure
  given:
  when: candidates.length == 0
  then:
    throw "workflow not found:"
  examples:
    example "guard trips":
      inputs:
      expected: error "workflow not found:"