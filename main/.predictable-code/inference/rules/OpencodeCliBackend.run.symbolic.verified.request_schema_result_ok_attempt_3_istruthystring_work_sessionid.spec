rule "opencodeCliBackend_run_ensures_request_schema_result_ok_attempt_3_istruthystring_work_sessionid"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(request.schema) || result.ok || (!(attempt == 3 || !(isTruthyString(work.sessionId))))"
  then:
  contracts:
    pre: call ensures "!(request.schema) || result.ok || (!(attempt == 3 || !(isTruthyString(work.sessionId))))"
  examples: