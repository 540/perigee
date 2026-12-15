rule "config_loadConfig_ensures_validate_file_claude_auth_api_key_istruthystring_process_env_anthropic_api_key"
  tier: pure
  effect: pure
  given:
  when: call precondition "!(validate(file)) || (!(claude.auth == \"api-key\" && !(isTruthyString(process.env.ANTHROPIC_API_KEY))))"
  then:
  contracts:
    pre: call ensures "!(validate(file)) || (!(claude.auth == \"api-key\" && !(isTruthyString(process.env.ANTHROPIC_API_KEY))))"
  examples: