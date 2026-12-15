rule "_dest2_lambda_79_51_ensures_side_status_rejected"
  tier: pure
  effect: pure
  given:
  when: call precondition "side.status != \"rejected\""
  then:
  contracts:
    pre: call ensures "side.status != \"rejected\""
  examples: