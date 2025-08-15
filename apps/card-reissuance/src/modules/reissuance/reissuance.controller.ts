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
  Query,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiParam,
  ApiProperty,
  ApiQuery,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import { CIDError } from "@core/common";
import { AppLogger, AUTHORIZER_AUTH_KEY, ContextDecorator, ContextDto } from "@core/nestjs-shared";

import {
  ReissuanceByDateParamsDto,
  ReissuanceByProgramRequestParamsDto,
} from "./dto/reissuance-request-params.dto";
import {
  ReissuanceDto,
  TriggerTestDto,
  UpdatableReissuanceDto,
  UpdatableReissuanceShippingPreference,
} from "./dto/reissuance.dto";
import { ReissuanceService } from "./reissuance.service";

export class GetCardReissuanceStatusParamsDto {
  @ApiProperty({
    type: String,
    description: "Organization ID",
  })
  orgID!: string;
}
@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("Card reissuance API")
@Controller({ path: "/v3.0" })
export class ReissuanceController {
  constructor(
    private readonly reissuanceService: ReissuanceService,
    private readonly logger: AppLogger,
  ) {}

  @ApiOperation({
    description: "Gets an organization's card reissuance programs and their state",
    summary: "Gets an organization's card reissuance programs and their state",
  })
  @ApiQuery({
    name: "programid",
    type: String,
    description: "programID of an org, pipe char ( | ) should be encoded as %7C. Optional",
    required: false,
  })
  @Get()
  async getEntity(
    @ContextDecorator() ctx: ContextDto,
    @Query("programid") programid?: string,
  ): Promise<any> {
    this.logger.verbose(
      ctx,
      `Getting card reissuance for card program ${programid} in ${ctx.user.orgID}`,
    );
    return await this.reissuanceService.getEntitiesByOrg(ctx, programid ?? "");
  }

  @ApiOperation({
    description: "Gets card reissuance details for all orgs where expiration date set to date",
    summary: "Gets card reissuance details for all orgs where expiration date set to date",
  })
  @ApiParam({
    name: "expiration",
    description: "expiration for card program in the YYMM format, ex. 2712",
    required: true,
    type: String,
  })
  @Get("/expiration/:expiration")
  async getEntityByExpiration(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: ReissuanceByDateParamsDto,
  ): Promise<any> {
    const { expiration } = params;
    this.logger.verbose(ctx, `Getting card reissuance for card program ${expiration}`);

    if (expiration?.length !== 4) {
      throw new Error("Input expirationYYMM must be 4 letters long.");
    }
    const formattedDate = this.reissuanceService.formatExpirationDate(expiration);
    return await this.reissuanceService.getEntitiesByDate(ctx, formattedDate);
  }

  @ApiOperation({
    description: "Adds a card program entity",
    summary: "Adds a card program entity",
  })
  @ApiBody({
    description: "Card program object to create",
    type: Object,
    schema: {
      properties: {
        cardProgramID: { type: "string", description: "ID of the card program" },
        orgID: { type: "string", description: "ID of the organization" },
      },
      required: ["cardProgramID", "orgID"],
    },
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Card program entity created successfully",
    type: ReissuanceDto,
  })
  @Post()
  async addEntity(
    @ContextDecorator() ctx: ContextDto,
    @Body()
    payload: {
      cardProgramID: string;
      orgID: string;
    },
  ): Promise<ReissuanceDto> {
    try {
      const data = await this.reissuanceService.prepareNewEntity(ctx, {
        cardProgramID: payload.cardProgramID,
        orgID: payload.orgID,
      });

      await this.reissuanceService.addEntity(ctx, data);

      const res = await this.reissuanceService.getEntitiesByOrg(ctx, payload.cardProgramID);
      if (res[0]) {
        return res[0];
      }
      throw new HttpException("Something went wrong", HttpStatus.INTERNAL_SERVER_ERROR);
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to save card program.", {
        error: CIDError.exposeErrorProperties(error),
      });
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
    description: "Delete a card program",
    summary: "Delete a card program",
  })
  @ApiParam({
    name: "programID",
    description: "programID to be deleted, pipe char ( | ) should be encoded as %7C",
    required: true,
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
  })
  @Delete(":programID")
  async deleteEntity(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: ReissuanceByProgramRequestParamsDto,
  ): Promise<HttpStatus> {
    try {
      const { programID } = params;
      await this.reissuanceService.deleteEntity(ctx, programID);
      return HttpStatus.OK;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to delete card program.", {
        error: CIDError.exposeErrorProperties(error),
      });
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
    description: "Updates a card program",
    summary: "Updates a card program",
  })
  @ApiParam({
    name: "programID",
    description: "programID to be updated, pipe char ( | ) should be encoded as %7C",
    required: true,
    type: String,
  })
  @ApiBody({
    description: "Card program object to updated",
    type: UpdatableReissuanceDto,
  })
  @ApiResponse({
    status: HttpStatus.OK,
  })
  @Put(":programID")
  async updateEntity(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: ReissuanceByProgramRequestParamsDto,
    @Body() updates: UpdatableReissuanceDto,
  ): Promise<HttpStatus> {
    const { programID } = params;
    try {
      this.logger.verbose(ctx, `Updating card program ${programID}`, { updates });
      await this.reissuanceService.updateEntity(ctx, programID, updates);
      return HttpStatus.OK;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to update card program.", {
        error: CIDError.exposeErrorProperties(error),
      });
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
    description: "Updates a card program's shipping preference by FM",
    summary: "Updates shipping preference.",
  })
  @ApiParam({
    name: "programID",
    description: "programID to be updated, pipe char ( | ) should be encoded as %7C",
    required: true,
    type: String,
  })
  @ApiBody({
    description: "Card program object to updated",
    type: UpdatableReissuanceShippingPreference,
  })
  @ApiResponse({
    status: HttpStatus.OK,
  })
  @Put(":programID/shippingpreference")
  async updateShippingPreference(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: ReissuanceByProgramRequestParamsDto,
    @Body() updates: UpdatableReissuanceShippingPreference,
  ): Promise<HttpStatus> {
    const { programID } = params;
    try {
      await this.reissuanceService.updateShippingPreference(ctx, programID, updates);
      return HttpStatus.OK;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to update card program.", {
        error: CIDError.exposeErrorProperties(error),
      });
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
    description: "Tests card reissuance events",
    summary: "Tests card reissuance events",
  })
  @ApiBody({
    description: "Trigger reminders and/or change expiration dates",
    type: TriggerTestDto,
  })
  @ApiResponse({
    status: HttpStatus.OK,
  })
  @Post("/test")
  async triggerTest(
    @ContextDecorator() ctx: ContextDto,
    @Body() body: TriggerTestDto,
  ): Promise<HttpStatus> {
    try {
      await this.reissuanceService.triggerTest(ctx, body);
      return HttpStatus.OK;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to trigger event.", {
        error: CIDError.exposeErrorProperties(error),
      });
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
