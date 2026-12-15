rule "config_loadConfig_ensures_validate_file"
  tier: pure
  effect: pure
  given:
  when: call precondition "validate(file)"
  then:
  contracts:
    pre: call ensures "validate(file)"
  examples: