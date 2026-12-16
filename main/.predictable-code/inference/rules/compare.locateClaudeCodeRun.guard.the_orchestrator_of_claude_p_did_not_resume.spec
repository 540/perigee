rule "compare_locateClaudeCodeRun_guard_the_orchestrator_of_claude_p_did_not_resume"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "the orchestrator of claude -p did not resume"
  examples:
    example "guard trips":
      inputs:
      expected: error "the orchestrator of claude -p did not resume"