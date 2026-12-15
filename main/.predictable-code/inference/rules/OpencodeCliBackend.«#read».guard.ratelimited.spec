rule "opencodeCliBackend_«#read»_guard_ratelimited"
  tier: pure
  effect: pure
  given:
  when: error != null and status == 429
  then:
    throw "RateLimited"
  examples:
    example "guard trips":
      inputs:
      expected: error "RateLimited"