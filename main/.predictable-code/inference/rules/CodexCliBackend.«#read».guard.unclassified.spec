rule "codexCliBackend_«#read»_guard_unclassified"
  tier: pure
  effect: pure
  given:
  when: events == null
  then:
    throw "#unclassified"
  examples:
    example "guard trips":
      inputs:
      expected: error "#unclassified"