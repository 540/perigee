rule "execBackend_run_inherits_ExecBackend_«#structured»_backenderror"
  tier: pure
  effect: pure
  given:
  when: call «#structured»_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits ExecBackend.«#structured» guard":
      inputs:
      expected: error "BackendError"