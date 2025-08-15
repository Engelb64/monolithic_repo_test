import { type IRuleRepository, type IRuleRepositoryProvider } from "../Types";
// repository implementations
import { DynamoDBRuleRepository } from "./DynamoDBRepository";

/**
 * The main responsibility of the provider is
 * to decide what repository for which source of rules should be used
 * For now it supports DynamoDB and ES sources
 */
export class RuleRepositoryProvider implements IRuleRepositoryProvider {
  // @ts-expect-error TS2564
  private dynamoDBRepository: IRuleRepository;

  getDynamoDBRepository(): IRuleRepository {
    if (!this.dynamoDBRepository) {
      this.dynamoDBRepository = new DynamoDBRuleRepository();
    }
    return this.dynamoDBRepository;
  }
}
