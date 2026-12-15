rule "execBackend_run_guard_backenderror"
  tier: pure
  effect: pure
  given:
  when: (block == undefined or exit.overflow == true) or exit.code != 0
  then:
    throw "BackendError"
  examples:
    example "guard trips":
      inputs:
      expected: error "BackendError"