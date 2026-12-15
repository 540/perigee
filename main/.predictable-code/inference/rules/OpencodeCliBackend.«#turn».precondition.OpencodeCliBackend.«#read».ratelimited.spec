rule "opencodeCliBackend_«#turn»_inherits_OpencodeCliBackend_«#read»_ratelimited"
  tier: pure
  effect: pure
  given:
  when: call «#read»_would_throw "RateLimited"
  then:
    throw "RateLimited"
  examples:
    example "caller hits OpencodeCliBackend.«#read» guard":
      inputs:
      expected: error "RateLimited"