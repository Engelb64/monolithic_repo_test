import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { LambdaService } from "../lambda";
import { OrganizationsService } from "./organizations.service";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
  ],
  providers: [OrganizationsService, LambdaService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
