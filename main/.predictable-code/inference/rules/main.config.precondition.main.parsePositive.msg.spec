rule "main_config_inherits_main_parsePositive_msg"
  tier: pure
  effect: pure
  given:
  when: call parsePositive_would_throw "--"
  then:
    throw "--"
  examples:
    example "caller hits main.parsePositive guard":
      inputs:
      expected: error "--"