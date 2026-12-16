rule "compare_locateClaudeCodeRun_guard_the_workflow_tool_did_not_start_the_run"
  tier: pure
  effect: pure
  given:
  when: runId == undefined
  then:
    throw "the Workflow tool did not start the run:"
  examples:
    example "guard trips":
      inputs:
      expected: error "the Workflow tool did not start the run:"