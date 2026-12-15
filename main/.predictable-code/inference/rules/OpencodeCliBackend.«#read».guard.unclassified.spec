rule "opencodeCliBackend_«#read»_guard_unclassified"
  tier: pure
  effect: pure
  given:
  when: (events == null or error != null) or exit.code != 0
  then:
    throw "#unclassified"
  examples:
    example "guard trips":
      inputs:
      expected: error "#unclassified"