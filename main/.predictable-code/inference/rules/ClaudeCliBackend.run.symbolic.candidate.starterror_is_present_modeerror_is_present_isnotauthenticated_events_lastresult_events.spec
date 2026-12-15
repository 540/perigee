rule "claudeCliBackend_run_requires_starterror_is_present_modeerror_is_present_isnotauthenticated_events_lastresult_events"
  tier: pure
  effect: pure
  given:
  when: call precondition "startError is present || !(modeError is present) || !(isNotAuthenticated(events, lastResult(events)))"
  then:
    throw "startError is present || !(modeError is present) || !(isNotAuthenticated(events, lastResult(events)))"
  contracts:
    pre: call requires "startError is present || !(modeError is present) || !(isNotAuthenticated(events, lastResult(events)))"
  examples: