import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { LambdaService } from "../lambda";
import { UsersService } from "./users.service";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
  ],
  providers: [UsersService, LambdaService],
  exports: [UsersService],
})
export class UsersModule {}
