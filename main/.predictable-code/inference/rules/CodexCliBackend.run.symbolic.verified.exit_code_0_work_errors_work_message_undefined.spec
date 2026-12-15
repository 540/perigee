rule "codexCliBackend_run_ensures_exit_code_0_work_errors_work_message_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(exit.code != 0 || work.errors || work.message == undefined)"
  then:
  contracts:
    pre: call ensures "!(exit.code != 0 || work.errors || work.message == undefined)"
  examples: