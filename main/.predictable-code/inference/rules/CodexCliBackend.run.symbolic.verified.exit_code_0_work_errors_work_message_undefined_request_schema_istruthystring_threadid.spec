rule "codexCliBackend_run_ensures_exit_code_0_work_errors_work_message_undefined_request_schema_istruthystring_threadid"
  tier: pure
  effect: pure
  given:
  when: call precondition "(exit.code != 0 || work.errors || work.message == undefined) || !(request.schema) || isTruthyString(threadId)"
  then:
  contracts:
    pre: call ensures "(exit.code != 0 || work.errors || work.message == undefined) || !(request.schema) || isTruthyString(threadId)"
  examples: