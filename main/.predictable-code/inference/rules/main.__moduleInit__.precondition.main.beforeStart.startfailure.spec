rule "main___moduleInit___inherits_main_beforeStart_startfailure"
  tier: pure
  effect: pure
  given:
  when: call beforeStart_would_throw "StartFailure"
  then:
    throw "StartFailure"
  examples:
    example "caller hits main.beforeStart guard":
      inputs:
      expected: error "StartFailure"