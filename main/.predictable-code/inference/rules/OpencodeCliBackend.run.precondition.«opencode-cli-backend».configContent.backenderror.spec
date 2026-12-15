rule "opencodeCliBackend_run_inherits_«opencode-cli-backend»_configContent_backenderror"
  tier: pure
  effect: pure
  given:
  when: call configContent_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits «opencode-cli-backend».configContent guard":
      inputs:
      expected: error "BackendError"