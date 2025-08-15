import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";

import { AmplitudeController } from "./amplitude.controller";
import { AmplitudeService } from "./amplitude.service";

@Module({
  imports: [HttpModule],
  controllers: [AmplitudeController],
  providers: [AmplitudeService],
  exports: [AmplitudeService],
})
export class AmplitudeModule {}
