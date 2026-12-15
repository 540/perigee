rule "config_loadConfig_guard_invalid_config"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "invalid config"
  examples:
    example "guard trips":
      inputs:
      expected: error "invalid config"