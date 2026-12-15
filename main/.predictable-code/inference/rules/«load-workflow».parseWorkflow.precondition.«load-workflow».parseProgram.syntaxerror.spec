rule "«load-workflow»_parseWorkflow_inherits_«load-workflow»_parseProgram_syntaxerror"
  tier: pure
  effect: pure
  given:
  when: call parseProgram_would_throw "SyntaxError"
  then:
    throw "SyntaxError"
  examples:
    example "caller hits «load-workflow».parseProgram guard":
      inputs:
      expected: error "SyntaxError"