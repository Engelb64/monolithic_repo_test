import { type Event } from "@amplitude/analytics-types";
import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { AUTHORIZER_AUTH_KEY, ContextDecorator, ContextDto } from "@core/nestjs-shared";

import { AmplitudeService } from "./amplitude.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("metrics", "sqs")
@Controller({ path: "/v3.0/events" })
export class AmplitudeController {
  constructor(private readonly amplitudeService: AmplitudeService) {}

  @ApiOperation({
    description: "Sends an array of events to amplitude",
    summary: "Sends an array of events to amplitude",
  })
  @ApiBody({
    isArray: true,
    description: "array of metric events",
    type: Event,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "returns 200",
  })
  @Post()
  @HttpCode(200)
  async sendEvents(
    @ContextDecorator() ctx: ContextDto,
    @Body() events: Event[],
  ): Promise<HttpStatus> {
    await new Promise(() => {
      // prevents linting error until used in implementation
      console.log("EVENTS:", events);
      console.log("CTX:", ctx);
    });
    return 200;
  }
}
