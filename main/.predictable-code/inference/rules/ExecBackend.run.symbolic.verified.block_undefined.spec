rule "execBackend_run_ensures_block_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "block != undefined"
  then:
  contracts:
    pre: call ensures "block != undefined"
  examples: