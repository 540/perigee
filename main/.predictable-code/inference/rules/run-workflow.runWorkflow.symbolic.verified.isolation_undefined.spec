rule "run-workflow_runWorkflow_ensures_isolation_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "isolation == undefined"
  then:
  contracts:
    pre: call ensures "isolation == undefined"
  examples: