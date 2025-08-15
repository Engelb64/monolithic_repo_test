import { Controller, Get } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { AUTHORIZER_AUTH_KEY } from "@core/nestjs-shared";

import { StatusService } from "./status.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("status")
@Controller({ path: "/v3.0/status" })

/** This is a place holder route */
export class StatusController {
  constructor(private readonly statusService: StatusService) {}

  @Get()
  @ApiOperation({
    summary: "Get service status",
    description: "Retrieves the current status of the service",
  })
  @ApiResponse({ status: 200, description: "Service status retrieved successfully" })
  getStatus(): string {
    return this.statusService.getStatus();
  }
}
