rule "«load-workflow»_parseWorkflow_inherits_«load-workflow»_literalValue_error"
  tier: pure
  effect: pure
  given:
  when: call literalValue_would_throw "Error"
  then:
    throw "Error"
  examples:
    example "caller hits «load-workflow».literalValue guard":
      inputs:
      expected: error "Error"