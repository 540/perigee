rule "opencodeCliBackend_«#turn»_inherits_OpencodeCliBackend_«#read»_backenderror"
  tier: pure
  effect: pure
  given:
  when: call «#read»_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits OpencodeCliBackend.«#read» guard":
      inputs:
      expected: error "BackendError"