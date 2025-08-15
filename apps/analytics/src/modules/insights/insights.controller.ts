import { Body, Controller, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { AUTHORIZER_AUTH_KEY, ContextDecorator, ContextDto } from "@core/nestjs-shared";

import { GetInsightsParamsDto, GetInsightsRequestDto, TravelInsightsDto, ViewName } from "./dto";
import { InsightsService } from "./insights.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("analytics")
@Controller({ path: "/v3.0/insights" })
export class InsightsController {
  constructor(private readonly insightsService: InsightsService) {}

  @ApiOperation({
    description: "Gets aggregations of expenses by filter",
    summary: "Gets a list of aggregations of expense",
  })
  @ApiParam({
    name: "viewName",
    description: "Possible view names",
    required: true,
    enum: [ViewName.travelAll, ViewName.travelAirfare, ViewName.travelHotel, ViewName.travelCar],
    type: String,
  })
  @ApiBody({
    description: "Filters to get aggregations of expenses",
    type: GetInsightsRequestDto,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Aggregations of expenses by filter",
    type: TravelInsightsDto,
  })
  @Post(":viewName")
  @HttpCode(200)
  async getInsights(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: GetInsightsParamsDto,
    @Body() filter: GetInsightsRequestDto,
  ): Promise<TravelInsightsDto> {
    const { viewName } = params;
    return await this.insightsService.getInsights(ctx, viewName, filter);
  }
}
