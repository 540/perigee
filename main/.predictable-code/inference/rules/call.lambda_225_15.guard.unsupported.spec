rule "call_lambda_225_15_guard_unsupported"
  tier: pure
  effect: pure
  given:
  when: isolation != undefined
  then:
    throw "unsupported"
  examples:
    example "guard trips":
      inputs:
      expected: error "unsupported"