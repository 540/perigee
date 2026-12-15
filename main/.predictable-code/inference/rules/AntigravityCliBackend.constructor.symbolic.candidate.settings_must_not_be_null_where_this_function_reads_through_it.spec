rule "antigravityCliBackend_constructor_requires_settings_must_not_be_null_where_this_function_reads_through_it"
  tier: pure
  effect: pure
  given:
  when: call precondition "`settings` must not be null where this function reads through it."
  then:
    throw "`settings` must not be null where this function reads through it."
  contracts:
    pre: call requires "`settings` must not be null where this function reads through it."
  examples: