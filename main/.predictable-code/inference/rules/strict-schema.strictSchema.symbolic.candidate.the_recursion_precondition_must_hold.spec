rule "strict-schema_strictSchema_requires_the_recursion_precondition_must_hold"
  tier: pure
  effect: pure
  given:
  when: call precondition "The recursion precondition must hold."
  then:
    throw "The recursion precondition must hold."
  contracts:
    pre: call requires "The recursion precondition must hold."
  examples: