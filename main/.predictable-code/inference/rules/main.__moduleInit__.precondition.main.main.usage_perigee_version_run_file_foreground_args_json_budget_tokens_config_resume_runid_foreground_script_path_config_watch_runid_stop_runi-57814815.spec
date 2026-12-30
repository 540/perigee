rule "main___moduleInit___inherits_main_main_usage_perigee_version_run_file_foreground_args_json_budget_tokens_config_resume_runid_foreground_script_path_config_watch_runid_stop_runid_runs_list_config_concurrency_n_agent_timeout_minutes_model_model_permission_mode_mode_disallowed_tools_rule_setting_sources_list_language_language_dangerously_skip_permissions_routes_file"
  tier: pure
  effect: pure
  given:
  when: call main_would_throw "usage: perigee --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list\nCONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--language LANGUAGE] [--dangerously-skip-permissions] [--routes FILE]"
  then:
    throw "usage: perigee --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list\nCONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--language LANGUAGE] [--dangerously-skip-permissions] [--routes FILE]"
  examples:
    example "caller hits main.main guard":
      inputs:
      expected: error "usage: perigee --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list\nCONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--language LANGUAGE] [--dangerously-skip-permissions] [--routes FILE]"