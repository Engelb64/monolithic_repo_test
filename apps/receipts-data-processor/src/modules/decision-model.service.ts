import { Injectable } from "@nestjs/common";

import type { ISmartReceiptsRecord } from "@core/center-sdk";
import { AppLogger, ContextDto } from "@core/nestjs-shared";
import { Conditions, IDescribedEvaluation } from "@core/rule-builder";

import { ReceiptActions } from "../Actions";
import { Rule } from "./rules/consts";

const minimumConfidenceLevelForReceiptGeneration = 100;
const initialComplianceConfidenceLevel = 100;
@Injectable()
export class DecisionModelService {
  constructor(
    private readonly logger: AppLogger, // private readonly preprocessor: PreprocessorService,
  ) {}

  public async run(
    ctx: ContextDto,
    entity: ISmartReceiptsRecord,
    rules: Rule[],
  ): Promise<{ canGenerateReceipt: boolean; entity: ISmartReceiptsRecord }> {
    entity.complianceConfidenceLevel = initialComplianceConfidenceLevel;
    entity.nonComplianceReasons = [];

    for await (const rule of rules) {
      if (Conditions.match(entity, rule)) {
        this.logger.verbose(ctx, "Conditions match for entity. Executing actions...", {
          actions: rule.actions,
          entity,
          rule,
        });

        await ReceiptActions.execute({
          entity,
          actions: rule.actions,
        });

        entity.nonComplianceReasons.push(rule as unknown as IDescribedEvaluation);
      }
    }

    return {
      entity,
      canGenerateReceipt: ReceiptActions.canGenerateReceipt(
        entity,
        minimumConfidenceLevelForReceiptGeneration,
      ),
    };
  }
}
