rule "main_beforeStart_guard_startfailure"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "StartFailure"
  examples:
    example "guard trips":
      inputs:
      expected: error "StartFailure"