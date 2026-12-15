rule "main_parsePositive_guard_msg"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "--"
  examples:
    example "guard trips":
      inputs:
      expected: error "--"