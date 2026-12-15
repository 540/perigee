rule "antigravity-cli-backend_promptOf_ensures_istruthystring_agenttype_instructions_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(isTruthyString(agentType)) || instructions != undefined"
  then:
  contracts:
    pre: call ensures "!(isTruthyString(agentType)) || instructions != undefined"
  examples: