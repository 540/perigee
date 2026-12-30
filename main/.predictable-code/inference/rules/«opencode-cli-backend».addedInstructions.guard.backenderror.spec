rule "«opencode-cli-backend»_addedInstructions_guard_backenderror"
  tier: pure
  effect: pure
  given:
  when: definition == undefined
  then:
    throw "BackendError"
  examples:
    example "guard trips":
      inputs:
      expected: error "BackendError"