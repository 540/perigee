rule "routes_loadRoutes_guard_invalid_routes"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "invalid routes"
  examples:
    example "guard trips":
      inputs:
      expected: error "invalid routes"