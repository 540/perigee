rule "main___moduleInit___inherits_main_waitForStart_run"
  tier: pure
  effect: pure
  given:
  when: call waitForStart_would_throw "run"
  then:
    throw "run"
  examples:
    example "caller hits main.waitForStart guard":
      inputs:
      expected: error "run"