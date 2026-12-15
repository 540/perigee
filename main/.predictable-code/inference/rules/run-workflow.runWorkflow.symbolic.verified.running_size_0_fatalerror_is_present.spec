rule "run-workflow_runWorkflow_ensures_running_size_0_fatalerror_is_present"
  tier: pure
  effect: pure
  given:
  when: call precondition "running.size > 0 || !(fatalError is present)"
  then:
  contracts:
    pre: call ensures "running.size > 0 || !(fatalError is present)"
  examples: