rule "watch_watchRun_ensures_existssync_join_rundir_journal_jsonl"
  tier: pure
  effect: pure
  given:
  when: call precondition "existsSync(join(runDir, \"journal.jsonl\"))"
  then:
  contracts:
    pre: call ensures "existsSync(join(runDir, \"journal.jsonl\"))"
  examples: