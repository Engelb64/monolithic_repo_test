import { Module } from "@nestjs/common";

import { DecisionModelService } from "./decision-model.service";

@Module({
  imports: [],
  controllers: [],
  providers: [DecisionModelService],
  exports: [DecisionModelService],
})
export class DecisionModelModule {}
