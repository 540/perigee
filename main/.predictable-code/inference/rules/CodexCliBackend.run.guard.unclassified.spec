rule "codexCliBackend_run_guard_unclassified"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "#unclassified"
  examples:
    example "guard trips":
      inputs:
      expected: error "#unclassified"