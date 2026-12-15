rule "opencodeCliBackend_run_ensures_request_schema_work_message_undefined"
  tier: pure
  effect: pure
  given:
  when: call precondition "request.schema || work.message != undefined"
  then:
  contracts:
    pre: call ensures "request.schema || work.message != undefined"
  examples: