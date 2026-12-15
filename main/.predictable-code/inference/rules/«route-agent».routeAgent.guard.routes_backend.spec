rule "«route-agent»_routeAgent_guard_routes_backend"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "routes: backend"
  examples:
    example "guard trips":
      inputs:
      expected: error "routes: backend"