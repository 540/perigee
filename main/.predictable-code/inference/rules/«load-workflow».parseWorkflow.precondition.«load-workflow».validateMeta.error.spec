rule "«load-workflow»_parseWorkflow_inherits_«load-workflow»_validateMeta_error"
  tier: pure
  effect: pure
  given:
  when: call validateMeta_would_throw "Error"
  then:
    throw "Error"
  examples:
    example "caller hits «load-workflow».validateMeta guard":
      inputs:
      expected: error "Error"