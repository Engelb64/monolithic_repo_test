import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatadogTraceModule } from "nestjs-ddtrace";

import { MetricsModule } from "@core/metric-events/src/server/gateways/nestjs";
import { AppLoggerModule, LambdaModule, LambdaService } from "@core/nestjs-shared";

import { RolesModule } from "./roles/roles.module";
import { StatusModule } from "./status/status.module";
import { UserModule } from "./user/user.module";
import { UserRepository } from "./user/user.repository";
import { UserService } from "./user/user.service";

@Module({
  imports: [
    DatadogTraceModule.forRoot(),
    AppLoggerModule.forRoot("entitlements"),
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    HttpModule,
    StatusModule,
    RolesModule,
    UserModule,
    LambdaModule,
    MetricsModule,
  ],
  providers: [UserService, UserRepository, LambdaService],
})
export class AppModule {}
