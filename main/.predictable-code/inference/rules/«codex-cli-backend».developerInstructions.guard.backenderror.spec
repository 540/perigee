rule "«codex-cli-backend»_developerInstructions_guard_backenderror"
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