rule "codexCliBackend_«#format»_inherits_CodexCliBackend_«#read»_unclassified"
  tier: pure
  effect: pure
  given:
  when: call «#read»_would_throw "#unclassified"
  then:
    throw "#unclassified"
  examples:
    example "caller hits CodexCliBackend.«#read» guard":
      inputs:
      expected: error "#unclassified"