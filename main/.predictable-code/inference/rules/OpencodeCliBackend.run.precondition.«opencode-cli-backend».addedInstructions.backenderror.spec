rule "opencodeCliBackend_run_inherits_«opencode-cli-backend»_addedInstructions_backenderror"
  tier: pure
  effect: pure
  given:
  when: call addedInstructions_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits «opencode-cli-backend».addedInstructions guard":
      inputs:
      expected: error "BackendError"