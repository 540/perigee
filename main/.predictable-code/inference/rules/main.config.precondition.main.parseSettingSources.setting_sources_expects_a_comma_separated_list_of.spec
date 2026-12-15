rule "main_config_inherits_main_parseSettingSources_setting_sources_expects_a_comma_separated_list_of"
  tier: pure
  effect: pure
  given:
  when: call parseSettingSources_would_throw "--setting-sources expects a comma-separated list of"
  then:
    throw "--setting-sources expects a comma-separated list of"
  examples:
    example "caller hits main.parseSettingSources guard":
      inputs:
      expected: error "--setting-sources expects a comma-separated list of"