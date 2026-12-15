rule "route-agent_routeAgent_ensures_rule_must_not_be_null_where_this_function_reads_through_it"
  tier: pure
  effect: pure
  given:
  when: call precondition "`rule` must not be null where this function reads through it."
  then:
  contracts:
    pre: call ensures "`rule` must not be null where this function reads through it."
  examples: