rule "«run-workflow»_checkItems_guard_error"
  tier: pure
  effect: pure
  given:
  when: count > 4096
  then:
    throw "Error"
  examples:
    example "guard trips":
      inputs:
      expected: error "Error"