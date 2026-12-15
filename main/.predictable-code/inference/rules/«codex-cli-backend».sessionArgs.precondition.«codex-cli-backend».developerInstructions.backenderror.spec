rule "«codex-cli-backend»_sessionArgs_inherits_«codex-cli-backend»_developerInstructions_backenderror"
  tier: pure
  effect: pure
  given:
  when: call developerInstructions_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits «codex-cli-backend».developerInstructions guard":
      inputs:
      expected: error "BackendError"