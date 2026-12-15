rule "execBackend_run_ensures_block_undefined_exit_overflow_exit_code_0"
  tier: pure
  effect: pure
  given:
  when: call precondition "block == undefined || exit.overflow || exit.code == 0"
  then:
  contracts:
    pre: call ensures "block == undefined || exit.overflow || exit.code == 0"
  examples: