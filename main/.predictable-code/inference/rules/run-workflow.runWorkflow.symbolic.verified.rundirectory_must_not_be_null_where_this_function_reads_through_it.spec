rule "run-workflow_runWorkflow_ensures_rundirectory_must_not_be_null_where_this_function_reads_through_it"
  tier: pure
  effect: pure
  given:
  when: call precondition "`runDirectory` must not be null where this function reads through it."
  then:
  contracts:
    pre: call ensures "`runDirectory` must not be null where this function reads through it."
  examples: