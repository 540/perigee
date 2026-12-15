rule "main_parseSettingSources_guard_setting_sources_expects_a_comma_separated_list_of"
  tier: pure
  effect: pure
  given:
  when: true
  then:
    throw "--setting-sources expects a comma-separated list of"
  examples:
    example "guard trips":
      inputs:
      expected: error "--setting-sources expects a comma-separated list of"