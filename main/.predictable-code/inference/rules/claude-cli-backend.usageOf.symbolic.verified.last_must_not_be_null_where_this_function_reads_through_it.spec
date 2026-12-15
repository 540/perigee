rule "claude-cli-backend_usageOf_ensures_last_must_not_be_null_where_this_function_reads_through_it"
  tier: pure
  effect: pure
  given:
  when: call precondition "`last` must not be null where this function reads through it."
  then:
  contracts:
    pre: call ensures "`last` must not be null where this function reads through it."
  examples: