rule "opencode-cli-backend_agentDefinition_ensures_istruthystring_agenttype_definition_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(isTruthyString(agentType)) || definition != undefined"
  then:
  contracts:
    pre: call ensures "!(isTruthyString(agentType)) || definition != undefined"
  examples: