rule "compare_locateClaudeCodeRun_ensures_calls_length_0"
  tier: pure
  effect: pure
  given:
  when: call precondition "calls.length != 0"
  then:
  contracts:
    pre: call ensures "calls.length != 0"
  examples: