rule "main_parseBudget_guard_budget_expects_a_number_of_output_tokens_optionally_with_a_k_suffix"
  tier: pure
  effect: pure
  given:
  when: match == null
  then:
    throw "--budget expects a number of output tokens, optionally with a k suffix:"
  examples:
    example "guard trips":
      inputs:
      expected: error "--budget expects a number of output tokens, optionally with a k suffix:"