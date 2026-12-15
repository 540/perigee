rule "watch_watchRun_guard_unknown_run"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "unknown run:"
  examples:
    example "guard trips":
      inputs:
      expected: error "unknown run:"