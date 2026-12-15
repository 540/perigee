rule "routes_loadRoutes_ensures_path_undefined_validate_file"
  tier: pure
  effect: pure
  given:
  when: call precondition "path == undefined || validate(file)"
  then:
  contracts:
    pre: call ensures "path == undefined || validate(file)"
  examples: