import { Module } from "@nestjs/common";

import { LambdaModule, LambdaService } from "@core/nestjs-shared";

import { TinybirdModule } from "../tinybird/tinybird.module";
import { InsightsController } from "./insights.controller";
import { InsightsService } from "./insights.service";

@Module({
  imports: [TinybirdModule, LambdaModule],
  controllers: [InsightsController],
  providers: [InsightsService, LambdaService],
})
export class InsightsModule {}
