rule "concurrency_pipeline_inherits_«run-workflow»_checkItems_error"
  tier: pure
  effect: pure
  given:
  when: call checkItems_would_throw "Error"
  then:
    throw "Error"
  examples:
    example "caller hits «run-workflow».checkItems guard":
      inputs:
      expected: error "Error"