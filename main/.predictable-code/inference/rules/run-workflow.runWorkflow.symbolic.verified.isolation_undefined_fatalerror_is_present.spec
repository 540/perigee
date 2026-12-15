rule "run-workflow_runWorkflow_ensures_isolation_undefined_fatalerror_is_present"
  tier: pure
  effect: pure
  given:
  when: call precondition "isolation != undefined || !(fatalError is present)"
  then:
  contracts:
    pre: call ensures "isolation != undefined || !(fatalError is present)"
  examples: