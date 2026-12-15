rule "compare_locateClaudeCodeRun_ensures_calls_length_0_runid_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "calls.length == 0 || runId != undefined"
  then:
  contracts:
    pre: call ensures "calls.length == 0 || runId != undefined"
  examples: