rule "main_parsePermissionMode_guard_permission_mode_expects_one_of"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "--permission-mode expects one of"
  examples:
    example "guard trips":
      inputs:
      expected: error "--permission-mode expects one of"