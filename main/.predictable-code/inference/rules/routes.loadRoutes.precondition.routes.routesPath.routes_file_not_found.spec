rule "routes_loadRoutes_inherits_routes_routesPath_routes_file_not_found"
  tier: pure
  effect: pure
  given:
  when: call routesPath_would_throw "routes file not found:"
  then:
    throw "routes file not found:"
  examples:
    example "caller hits routes.routesPath guard":
      inputs:
      expected: error "routes file not found:"