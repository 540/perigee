rule "opencodeCliBackend_run_inherits_OpencodeCliBackend_«#run»_backenderror"
  tier: pure
  effect: pure
  given:
  when: call «#run»_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits OpencodeCliBackend.«#run» guard":
      inputs:
      expected: error "BackendError"