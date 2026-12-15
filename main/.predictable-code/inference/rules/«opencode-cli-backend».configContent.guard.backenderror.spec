rule "«opencode-cli-backend»_configContent_guard_backenderror"
  tier: pure
  effect: pure
  given:
  when: system == undefined
  then:
    throw "BackendError"
  examples:
    example "guard trips":
      inputs:
      expected: error "BackendError"