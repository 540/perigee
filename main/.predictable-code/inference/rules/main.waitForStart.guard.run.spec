rule "main_waitForStart_guard_run"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "run"
  examples:
    example "guard trips":
      inputs:
      expected: error "run"