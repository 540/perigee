rule "opencodeCliBackend_«#read»_guard_backenderror"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "BackendError"
  examples:
    example "guard trips":
      inputs:
      expected: error "BackendError"