rule "resolve-workflow_resolveWorkflow_ensures_ispath_requested_existssync_path"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(isPath(requested)) || existsSync(path)"
  then:
  contracts:
    pre: call ensures "!(isPath(requested)) || existsSync(path)"
  examples: