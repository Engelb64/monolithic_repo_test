import { Body, Controller, Param, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { CIDError } from "@core/common";
import { AppLogger, AUTHORIZER_AUTH_KEY, ContextDecorator, ContextDto } from "@core/nestjs-shared";

import { SyncUserRolesRequestDto } from "./dto/user.dto";
import { UserService } from "./user.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("user")
@Controller({ path: "/v3.0/users" })
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly logger: AppLogger,
  ) {}

  @ApiBody({
    description: "Sync user roles",
    type: SyncUserRolesRequestDto,
  })
  @Post(":userid/syncroles")
  async syncUserRoles(
    @ContextDecorator() ctx: ContextDto,
    @Param("userid") _: string,
    @Body() payload: SyncUserRolesRequestDto,
  ): Promise<string> {
    try {
      return await this.userService.syncUserRoles(ctx, payload);
    } catch (error) {
      this.logger.error(ctx, "Failed to sync user roles", {
        error: CIDError.exposeErrorProperties(error),
      });

      throw error;
    }
  }
}
