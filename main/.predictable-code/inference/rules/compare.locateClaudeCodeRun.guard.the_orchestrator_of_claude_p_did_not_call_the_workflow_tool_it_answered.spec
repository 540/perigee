rule "compare_locateClaudeCodeRun_guard_the_orchestrator_of_claude_p_did_not_call_the_workflow_tool_it_answered"
  tier: pure
  effect: pure
  given:
  when: calls.length == 0
  then:
    throw "the orchestrator of claude -p did not call the Workflow tool; it answered:"
  examples:
    example "guard trips":
      inputs:
      expected: error "the orchestrator of claude -p did not call the Workflow tool; it answered:"