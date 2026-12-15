rule "opencode-cli-backend_configContent_ensures_istruthystring_agenttype_system_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(isTruthyString(agentType)) || system != undefined"
  then:
  contracts:
    pre: call ensures "!(isTruthyString(agentType)) || system != undefined"
  examples: