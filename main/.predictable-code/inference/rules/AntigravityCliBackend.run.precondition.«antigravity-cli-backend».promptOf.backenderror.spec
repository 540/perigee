rule "antigravityCliBackend_run_inherits_«antigravity-cli-backend»_promptOf_backenderror"
  tier: pure
  effect: pure
  given:
  when: call promptOf_would_throw "BackendError"
  then:
    throw "BackendError"
  examples:
    example "caller hits «antigravity-cli-backend».promptOf guard":
      inputs:
      expected: error "BackendError"