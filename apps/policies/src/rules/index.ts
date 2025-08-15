import { RuleRepositoryProvider } from "./repository";
import { Rules as RuleService } from "./RuleService";

export * from "./Types";

export const Rules = new RuleService(new RuleRepositoryProvider());
