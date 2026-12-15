rule "opencode-cli-backend_sleep_ensures_signal_must_not_be_null_where_this_function_reads_through_it"
  tier: pure
  effect: pure
  given:
  when: call precondition "`signal` must not be null where this function reads through it."
  then:
  contracts:
    pre: call ensures "`signal` must not be null where this function reads through it."
  examples: