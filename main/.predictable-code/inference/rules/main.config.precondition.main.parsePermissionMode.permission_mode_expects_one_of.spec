rule "main_config_inherits_main_parsePermissionMode_permission_mode_expects_one_of"
  tier: pure
  effect: pure
  given:
  when: call parsePermissionMode_would_throw "--permission-mode expects one of"
  then:
    throw "--permission-mode expects one of"
  examples:
    example "caller hits main.parsePermissionMode guard":
      inputs:
      expected: error "--permission-mode expects one of"