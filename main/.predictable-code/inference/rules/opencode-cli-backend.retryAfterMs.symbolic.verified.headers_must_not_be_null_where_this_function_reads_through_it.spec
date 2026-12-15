rule "opencode-cli-backend_retryAfterMs_ensures_headers_must_not_be_null_where_this_function_reads_through_it"
  tier: pure
  effect: pure
  given:
  when: call precondition "`headers` must not be null where this function reads through it."
  then:
  contracts:
    pre: call ensures "`headers` must not be null where this function reads through it."
  examples: