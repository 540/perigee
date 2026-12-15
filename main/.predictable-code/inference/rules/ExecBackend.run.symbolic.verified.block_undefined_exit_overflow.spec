rule "execBackend_run_ensures_block_undefined_exit_overflow"
  tier: pure
  effect: pure
  given:
  when: call precondition "block == undefined || !(exit.overflow)"
  then:
  contracts:
    pre: call ensures "block == undefined || !(exit.overflow)"
  examples: