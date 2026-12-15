rule "«load-workflow»_loadWorkflow_inherits_«load-workflow»_parseWorkflow_error"
  tier: pure
  effect: pure
  given:
  when: call parseWorkflow_would_throw "Error"
  then:
    throw "Error"
  examples:
    example "caller hits «load-workflow».parseWorkflow guard":
      inputs:
      expected: error "Error"