rule "compare_locateClaudeCodeRun_guard_la_herramienta_workflow_no_lanz_la_ejecuci_n"
  tier: pure
  effect: pure
  given:
  when: runId == undefined
  then:
    throw "la herramienta Workflow no lanzó la ejecución:"
  examples:
    example "guard trips":
      inputs:
      expected: error "la herramienta Workflow no lanzó la ejecución:"