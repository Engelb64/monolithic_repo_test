import { HttpModule } from "@nestjs/axios";
import { Module } from "@nestjs/common";

import { TinybirdService } from "./tinybird.service";

@Module({
  imports: [HttpModule],
  providers: [TinybirdService],
  exports: [TinybirdService],
})
export class TinybirdModule {}
