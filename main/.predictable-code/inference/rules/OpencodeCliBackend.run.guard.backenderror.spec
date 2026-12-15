rule "opencodeCliBackend_run_guard_backenderror"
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