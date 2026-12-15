rule "resolve-workflow_resolveWorkflow_ensures_ispath_requested_inrepo_is_present_candidates_length_0"
  tier: pure
  effect: pure
  given:
  when: call precondition "isPath(requested) || inRepo is present || candidates.length != 0"
  then:
  contracts:
    pre: call ensures "isPath(requested) || inRepo is present || candidates.length != 0"
  examples: