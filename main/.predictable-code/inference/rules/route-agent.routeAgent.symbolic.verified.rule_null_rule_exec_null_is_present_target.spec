rule "route-agent_routeAgent_ensures_rule_null_rule_exec_null_is_present_target"
  tier: pure
  effect: pure
  given:
  when: call precondition "(rule != null ? rule.exec : null) is present || target"
  then:
  contracts:
    pre: call ensures "(rule != null ? rule.exec : null) is present || target"
  examples: