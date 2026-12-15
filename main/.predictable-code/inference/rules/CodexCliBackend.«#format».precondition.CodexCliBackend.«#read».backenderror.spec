rule "codexCliBackend_«#format»_inherits_CodexCliBackend_«#read»_backenderror"
  tier: pure
  effect: pure
  given:
  when: call «#read»_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits CodexCliBackend.«#read» guard":
      inputs:
      expected: error "BackendError"