import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { LambdaService } from "../lambda";
import { CardsService } from "./cards.service";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
  ],
  providers: [CardsService, LambdaService],
  exports: [CardsService],
})
export class CardsModule {}
