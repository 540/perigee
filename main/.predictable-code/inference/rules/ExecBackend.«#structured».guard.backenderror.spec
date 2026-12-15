rule "execBackend_«#structured»_guard_backenderror"
  tier: pure
  effect: pure
  given:
  when: problem != undefined
  then:
    throw "BackendError"
  examples:
    example "guard trips":
      inputs:
      expected: error "BackendError"