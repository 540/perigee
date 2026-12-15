rule "run-workflow_runWorkflow_ensures_usagelimitreached"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(usageLimitReached)"
  then:
  contracts:
    pre: call ensures "!(usageLimitReached)"
  examples: