rule "«antigravity-cli-backend»_promptOf_guard_backenderror"
  tier: pure
  effect: pure
  given:
  when: instructions == undefined
  then:
    throw "BackendError"
  examples:
    example "guard trips":
      inputs:
      expected: error "BackendError"