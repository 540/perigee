rule "process-groups_stopProcess_ensures_isreusedpid_pid_startedat_pidalive_pid_elapsed_gracems_pidalive_pid_body_failed_errorcode_error_esrch"
  tier: pure
  effect: pure
  given:
  when: call precondition "isReusedPid(pid, startedAt) || (pidAlive(pid) && elapsed < graceMs) || !(pidAlive(pid)) || >=body failed> || errorCode(error) == \"ESRCH\""
  then:
  contracts:
    pre: call ensures "isReusedPid(pid, startedAt) || (pidAlive(pid) && elapsed < graceMs) || !(pidAlive(pid)) || >=body failed> || errorCode(error) == \"ESRCH\""
  examples: