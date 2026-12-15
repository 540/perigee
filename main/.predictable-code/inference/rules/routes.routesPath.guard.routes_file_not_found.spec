rule "routes_routesPath_guard_routes_file_not_found"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "routes file not found:"
  examples:
    example "guard trips":
      inputs:
      expected: error "routes file not found:"