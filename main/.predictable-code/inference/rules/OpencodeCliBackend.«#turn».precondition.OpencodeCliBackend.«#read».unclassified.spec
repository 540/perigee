rule "opencodeCliBackend_«#turn»_inherits_OpencodeCliBackend_«#read»_unclassified"
  tier: pure
  effect: pure
  given:
  when: call «#read»_would_throw "#unclassified"
  then:
    throw "#unclassified"
  examples:
    example "caller hits OpencodeCliBackend.«#read» guard":
      inputs:
      expected: error "#unclassified"