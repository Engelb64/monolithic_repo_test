import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import {
  CardsModule,
  OrganizationsModule,
  SQSClientService,
  UsersModule,
} from "@core/nestjs-shared";

import { ReissuanceModule } from "../reissuance/reissuance.module";
import { ReissuanceRepository } from "../reissuance/reissuance.repository";
import { ReissuanceService } from "../reissuance/reissuance.service";
import { CommunicationsService } from "./communications.service";

@Module({
  imports: [CardsModule, OrganizationsModule, UsersModule, ReissuanceModule],

  providers: [
    CommunicationsService,
    ReissuanceService,
    ReissuanceRepository,
    SQSClientService,
    {
      provide: "FEATURE_FLAGS",
      useFactory: (configService: ConfigService) => () => {
        return new LaunchDarklyClient({
          sdkKey: configService.get<string>("FEATURE_FLAGS_SDK_KEY"),
        });
      },
      inject: [ConfigService],
    },
  ],
  exports: [CommunicationsService],
})
export class CommunicationsModule {}
