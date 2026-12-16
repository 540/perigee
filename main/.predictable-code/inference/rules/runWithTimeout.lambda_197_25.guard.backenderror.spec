rule "runWithTimeout_lambda_197_25_guard_backenderror"
  tier: pure
  effect: pure
  given:
  when: usageLimitReached == true
  then:
    throw "BackendError"
  examples:
    example "guard trips":
      inputs:
      expected: error "BackendError"