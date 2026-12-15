rule "compare_locateClaudeCodeRun_requires_calls_length_0_runid_undefined_calls_some"
  tier: pure
  effect: pure
  given:
  when: call precondition "calls.length == 0 || runId == undefined || calls.some(…)"
  then:
    throw "Error"
  contracts:
    pre: call requires "calls.length == 0 || runId == undefined || calls.some(…)"
  examples: