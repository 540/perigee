rule "agent-definition_agentsWithStructuredOutput_requires_tools_must_not_be_null_where_this_function_reads_through_it"
  tier: pure
  effect: pure
  given:
  when: call precondition "`tools` must not be null where this function reads through it."
  then:
    throw "`tools` must not be null where this function reads through it."
  contracts:
    pre: call requires "`tools` must not be null where this function reads through it."
  examples: