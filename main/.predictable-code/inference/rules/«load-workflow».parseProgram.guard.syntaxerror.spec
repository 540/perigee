rule "«load-workflow»_parseProgram_guard_syntaxerror"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "SyntaxError"
  examples:
    example "guard trips":
      inputs:
      expected: error "SyntaxError"