import { Module } from "@nestjs/common";

import { DynamoDbModule } from "@core/nestjs-shared";

import { ViewsController } from "./views.controller";
import { ViewsRepository } from "./views.repository";
import { ViewsService } from "./views.service";

@Module({
  imports: [DynamoDbModule.forRoot()],
  controllers: [ViewsController],
  providers: [ViewsService, ViewsRepository],
})
export class ViewsModule {}
