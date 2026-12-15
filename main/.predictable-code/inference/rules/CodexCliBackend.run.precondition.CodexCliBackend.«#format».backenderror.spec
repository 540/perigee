rule "codexCliBackend_run_inherits_CodexCliBackend_«#format»_backenderror"
  tier: pure
  effect: pure
  given:
  when: call «#format»_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits CodexCliBackend.«#format» guard":
      inputs:
      expected: error "BackendError"