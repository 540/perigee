rule "compare_locateClaudeCodeRun_guard_el_orquestador_de_claude_p_no_llam_a_la_herramienta_workflow_respondi"
  tier: pure
  effect: pure
  given:
  when: calls.length == 0
  then:
    throw "el orquestador de claude -p no llamó a la herramienta Workflow; respondió:"
  examples:
    example "guard trips":
      inputs:
      expected: error "el orquestador de claude -p no llamó a la herramienta Workflow; respondió:"