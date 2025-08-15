import { Module } from "@nestjs/common";

import { DynamoDbModule, LambdaModule, LambdaService } from "@core/nestjs-shared";

import { RolesController } from "./roles.controller";
import { EntitlementsRepository } from "./roles.repository";
import { RolesService } from "./roles.service";

@Module({
  imports: [DynamoDbModule.forRoot(), LambdaModule],
  controllers: [RolesController],
  providers: [RolesService, EntitlementsRepository, LambdaService],
  exports: [EntitlementsRepository],
})
export class RolesModule {}
