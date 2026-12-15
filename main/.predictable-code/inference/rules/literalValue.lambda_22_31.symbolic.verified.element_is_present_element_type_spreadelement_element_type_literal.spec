rule "literalValue_lambda_22_31_ensures_element_is_present_element_type_spreadelement_element_type_literal"
  tier: pure
  effect: pure
  given:
  when: call precondition "(!(element is present) || element.type == \"SpreadElement\") || element.type == \"Literal\""
  then:
  contracts:
    pre: call ensures "(!(element is present) || element.type == \"SpreadElement\") || element.type == \"Literal\""
  examples: