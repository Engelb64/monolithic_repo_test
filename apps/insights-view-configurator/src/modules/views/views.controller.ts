import {
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
} from "@nestjs/common";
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

import { AppLogger, AUTHORIZER_AUTH_KEY, ContextDecorator, ContextDto } from "@core/nestjs-shared";

import { ViewRequestParamsDto } from "./dto/view-request-params.dto";
import { ViewDto } from "./dto/view.dto";
import { ViewsService } from "./views.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("Insights view configurator")
@Controller({ path: "/v3.0/views" })
export class ViewsController {
  constructor(
    private readonly logger: AppLogger,
    private readonly viewsService: ViewsService,
  ) {}

  @ApiOperation({
    description: "Gets a list of user's views",
    summary: "Gets a list of user's views",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    isArray: true,
    type: ViewDto,
  })
  @Get()
  async getViews(@ContextDecorator() ctx: ContextDto): Promise<ViewDto[]> {
    try {
      const data = await this.viewsService.getViews(ctx);
      return data;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to get views.", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description: "Adds a view",
    summary: "Adds a view",
  })
  @ApiBody({
    description: "View object to create",
    type: ViewDto,
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
  })
  @Post()
  async addView(@ContextDecorator() ctx: ContextDto, @Body() view: ViewDto): Promise<any> {
    try {
      await this.viewsService.addView(ctx, view);
      return HttpStatus.CREATED;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to save view.", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description: "Adds a view",
    summary: "Adds a view",
  })
  @ApiParam({
    name: "viewId",
    description: "view id to update",
    required: true,
    type: String,
  })
  @ApiBody({
    description: "View object to update",
    type: ViewDto,
  })
  @ApiResponse({
    status: HttpStatus.OK,
  })
  @Put(":viewId")
  async updateView(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: ViewRequestParamsDto,
    @Body() updates: ViewDto,
  ): Promise<HttpStatus> {
    const { viewId } = params;
    try {
      await this.viewsService.updateView(ctx, viewId, updates);
      return HttpStatus.OK;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to update view.", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description: "Delete a view",
    summary: "Delete a view",
  })
  @ApiParam({
    name: "viewId",
    description: "View id to delete",
    required: true,
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
  })
  @Delete(":viewId")
  async deleteView(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: ViewRequestParamsDto,
  ): Promise<HttpStatus> {
    const { viewId } = params;
    try {
      await this.viewsService.deleteView(ctx, viewId);
      return HttpStatus.OK;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to delete view.", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      if (error instanceof Error) {
        errorMessage = error.message;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
