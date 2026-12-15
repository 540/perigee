rule "routes_loadRoutes_inherits_routes_parse_invalid_routes"
  tier: pure
  effect: pure
  given:
  when: call parse_would_throw "invalid routes"
  then:
    throw "invalid routes"
  examples:
    example "caller hits routes.parse guard":
      inputs:
      expected: error "invalid routes"