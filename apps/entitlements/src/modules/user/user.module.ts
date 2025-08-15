import { Module } from "@nestjs/common";

import { DynamoDbModule, LambdaModule, LambdaService } from "@core/nestjs-shared";

import { RolesModule } from "../roles/roles.module";
import { EntitlementsRepository } from "../roles/roles.repository";
import { UserController } from "./user.controller";
import { UserRepository } from "./user.repository";
import { UserService } from "./user.service";

@Module({
  imports: [DynamoDbModule.forRoot(), RolesModule, LambdaModule],
  controllers: [UserController],
  providers: [UserService, UserRepository, EntitlementsRepository, LambdaService],
  exports: [UserService],
})
export class UserModule {}
