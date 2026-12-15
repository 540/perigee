rule "compare_locateClaudeCodeRun_guard_el_orquestador_de_claude_p_no_reanud"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "el orquestador de claude -p no reanudó"
  examples:
    example "guard trips":
      inputs:
      expected: error "el orquestador de claude -p no reanudó"