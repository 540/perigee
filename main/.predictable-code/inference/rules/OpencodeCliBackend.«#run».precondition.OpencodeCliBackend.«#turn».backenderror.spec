rule "opencodeCliBackend_«#run»_inherits_OpencodeCliBackend_«#turn»_backenderror"
  tier: pure
  effect: pure
  given:
  when: call «#turn»_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits OpencodeCliBackend.«#turn» guard":
      inputs:
      expected: error "BackendError"