import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";

import type { TCardBehavior } from "@core/cards-sdk";
import { CIDError } from "@core/common";
import {
  AppLogger,
  AUTHORIZER_AUTH_KEY,
  ContextDecorator,
  ContextDto,
  pagedCollection,
} from "@core/nestjs-shared";

import {
  DeleteCardTemplateParamsDto,
  PatchOperation,
  SearchDto,
  TemplateDto,
  UpdateableTemplateDto,
} from "./dto/templates.dto";
import { TemplatesService } from "./templates.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("Card templates API")
@Controller({ path: "/v3.0" })
export class TemplatesController {
  constructor(
    private readonly templatesService: TemplatesService,
    private readonly logger: AppLogger,
  ) {}

  @ApiOperation({
    description: "Get card templates by org",
    summary: "Get card templates by org",
  })
  @ApiQuery({
    name: "prefix",
    description: "Prefix to filter card templates by name",
    required: false,
    type: String,
  })
  @ApiQuery({
    name: "limit",
    description: "Number of items per page",
    required: false,
    type: Number,
    example: 10,
  })
  @ApiQuery({
    name: "offset",
    description: "Pagination offset for next page",
    required: false,
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    type: [TemplateDto],
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "No card templates found",
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: "Internal server error",
  })
  @Get()
  @HttpCode(200)
  async getCardTemplates(
    @ContextDecorator() ctx: ContextDto,
    @Req() request,
    @Query("limit") limit = 25,
    @Query("prefix") prefix?: string,
  ) {
    try {
      const requestURI = `${request.protocol}://${request.get("host")}${request.originalUrl}`;
      this.logger.verbose(ctx, `Getting card templates with prefix: ${prefix}`);
      const res = await this.templatesService.getEntities({
        ctx,
        prefix,
      });
      if (!res.items || res.items.length === 0) {
        this.logger.warn(ctx, `No card templates found with prefix: ${prefix}`);
        throw new HttpException("No card templates found", HttpStatus.NOT_FOUND);
      }
      return pagedCollection({
        ctx,
        requestURI,
        items: res.items,
        limit,
        logger: this.logger,
      });
    } catch (error) {
      this.logger.error(ctx, "Failed to get card templates.", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException("Internal server error.", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description:
      "Get all card templates list for the org, we can use this endpoint for dropdown where we don`t need to know total items count",
    summary: "Get card templates list",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Card templates list",
    type: [TemplateDto],
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "No card templates found",
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: "Internal server error",
  })
  @Get("/dropdown-list")
  @HttpCode(200)
  async getPaginatedCardTemplates(@ContextDecorator() ctx: ContextDto): Promise<
    {
      ID: string;
      cardBehavior: TCardBehavior;
      isDefault: boolean;
      name: string;
    }[]
  > {
    try {
      const response = await this.templatesService.getEntities({
        ctx,
        onlyBasicAttributes: true,
      });

      if (response.items.length === 0) {
        this.logger.warn(ctx, "No card templates found");
        throw new HttpException("No card templates found", HttpStatus.NOT_FOUND);
      }

      return response.items;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Internal server error.";
      this.logger.error(ctx, "Failed to fetch paginated card templates.", {
        error,
      });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description: "Get card template by id",
    summary: "Get card template by id",
  })
  @ApiParam({
    name: "cardTemplateId",
    description: "ID of card template",
    required: true,
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    type: TemplateDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "Card template not found",
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: "Multiple entities found or other server error",
  })
  @Get("/:cardTemplateId")
  @HttpCode(200)
  async getCardTemplateByID(
    @ContextDecorator() ctx: ContextDto,
    @Param("cardTemplateId") cardTemplateId: string,
  ) {
    try {
      this.logger.verbose(ctx, `Getting card template by id ${cardTemplateId}`);
      const res = await this.templatesService.getEntityById(ctx, cardTemplateId);
      if (!res || res.length === 0) {
        this.logger.warn(ctx, `Card template with id ${cardTemplateId} not found.`);
        throw new HttpException(
          `Card template with id ${cardTemplateId} not found.`,
          HttpStatus.NOT_FOUND,
        );
      }
      if (res.length > 1) {
        throw new HttpException(
          `Multiple entities found for card template id ${cardTemplateId}.`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return res[0];
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Internal server error.";
      this.logger.error(ctx, "Failed to get card template by id.", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description: "Creates a card template",
    summary: "Creates a card template",
  })
  @ApiBody({
    description: "Card template object to create",
    type: UpdateableTemplateDto,
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Card template entity created successfully",
    type: TemplateDto,
  })
  @Post()
  async createEntity(
    @ContextDecorator() ctx: ContextDto,
    @Body() data: UpdateableTemplateDto,
  ): Promise<TemplateDto | undefined> {
    try {
      this.logger.verbose(ctx, "Adding card template");

      this.templatesService.validateLimits(data);
      if (data?.rules?.limit) {
        this.templatesService.validateUniqueMccsAndGroups(data.rules.limit.filter(Boolean));
      }
      await this.templatesService.validateNameUniqueness(ctx, data.name);

      if (data.isDefault) {
        await this.templatesService.unsetDefaultTemplate(ctx, data.cardBehavior);
      }
      const ID = await this.templatesService.addEntity(ctx, data);

      const res = await this.templatesService.getEntityById(ctx, ID);
      if (res?.length === 1) {
        return res[0];
      }
      throw new HttpException("Something went wrong", HttpStatus.INTERNAL_SERVER_ERROR);
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to save card template.", {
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
    description: "Patch update a card template",
    summary: "Patch update a card template",
  })
  @ApiParam({
    name: "cardTemplateId",
    description: "ID of the card template to be updated",
    required: true,
    type: String,
  })
  @ApiBody({
    description: "Array of patch operations to be applied to the card template",
    type: PatchOperation,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Card template updated successfully",
    type: TemplateDto,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "Card template not found",
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: "Invalid patch operation",
  })
  @Patch(":cardTemplateId")
  async patchCardTemplate(
    @ContextDecorator() ctx: ContextDto,
    @Param("cardTemplateId") cardTemplateId: string,
    @Body() patchOperations: PatchOperation[],
  ): Promise<TemplateDto> {
    try {
      const currentEntity = await this.templatesService.getEntityById(ctx, cardTemplateId);
      if (!currentEntity || currentEntity.length === 0) {
        throw new HttpException("Card template not found", HttpStatus.NOT_FOUND);
      }
      const updatedEntity = { ...currentEntity[0] };

      for (const { path, value, op } of patchOperations) {
        if (op === "replace" || op === "add") {
          const isValid = this.templatesService.validatePatchOperation(path, value);
          if (!isValid) {
            throw new HttpException(
              `Invalid value '${JSON.stringify(value)}' for path '${path}'.`,
              HttpStatus.BAD_REQUEST,
            );
          }

          if (path === "name" && typeof value === "string") {
            await this.templatesService.validateNameUniqueness(ctx, value);
          }

          if (path === "isDefault" && value === true) {
            await this.templatesService.unsetDefaultTemplate(ctx, updatedEntity.cardBehavior!);
          }
        }

        switch (op) {
          case "add":
          case "replace":
            this.templatesService.applyPatchOperation(updatedEntity, {
              path,
              value,
              op,
            });
            break;
          case "remove":
            this.templatesService.removePatchOperation(updatedEntity, path);
            break;
          default:
            throw new HttpException("Invalid patch operation", HttpStatus.BAD_REQUEST);
        }
      }

      this.templatesService.validateLimits(updatedEntity as UpdateableTemplateDto);
      if (updatedEntity?.rules?.limit) {
        this.templatesService.validateUniqueMccsAndGroups(
          updatedEntity.rules.limit.filter(Boolean),
        );
      }

      const dynamoDbEntity = this.templatesService.transformToDynamoDbSchema(
        ctx,
        cardTemplateId,
        updatedEntity,
      );

      await this.templatesService.updateEntity(ctx, cardTemplateId, dynamoDbEntity);

      const updatedResult = await this.templatesService.getEntityById(ctx, cardTemplateId);

      if (updatedResult.length === 0) {
        throw new HttpException("Updated entity not found", HttpStatus.NOT_FOUND);
      }

      return updatedResult[0]!;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Internal server error.";
      this.logger.error(ctx, "Failed to patch card template.", {
        error: CIDError.exposeErrorProperties(error),
      });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description: "Delete a card template",
    summary: "Delete a card template",
  })
  @ApiParam({
    name: "cardTemplateId",
    description: "cardTemplateId to be deleted",
    required: true,
    type: String,
  })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "Card template not found",
  })
  @Delete(":cardTemplateId")
  async deleteEntity(
    @ContextDecorator() ctx: ContextDto,
    @Param() params: DeleteCardTemplateParamsDto,
  ): Promise<HttpStatus> {
    try {
      const { cardTemplateId } = params;

      const exists = await this.templatesService.entityExists(ctx, cardTemplateId);
      if (!exists) {
        this.logger.warn(ctx, `Card template not found: ${cardTemplateId}`);
        throw new HttpException("Card template not found", HttpStatus.NOT_FOUND);
      }

      await this.templatesService.deleteEntity(ctx, cardTemplateId);
      return HttpStatus.NO_CONTENT;
    } catch (error) {
      let errorMessage = "Internal server error.";
      this.logger.error(ctx, "Failed to delete card template.", {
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
    description: "Search for card templates by a list of template IDs",
    summary: "Search card templates by template IDs",
  })
  @ApiBody({
    description: "List of template IDs to search for",
    schema: {
      type: "object",
      properties: {
        templateIDs: {
          type: "array",
          items: { type: "string" },
        },
      },
      required: ["templateIDs"],
    },
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Found card templates",
    type: [TemplateDto],
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "No card templates found",
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: "Invalid request payload",
  })
  @Post("/search/private")
  @HttpCode(200)
  async searchCardTemplates(
    @ContextDecorator() ctx: ContextDto,
    @Body() body: { templateIDs: string[] },
  ): Promise<TemplateDto[]> {
    try {
      const { templateIDs } = body;

      if (!Array.isArray(templateIDs) || templateIDs.length === 0) {
        throw new HttpException("templateIDs must be a non-empty array", HttpStatus.BAD_REQUEST);
      }

      this.logger.verbose(ctx, `Searching for templates: ${templateIDs.join(", ")}`);

      const templates = await this.templatesService.getTemplatesByIds(ctx, templateIDs);

      if (!templates || templates.length === 0) {
        this.logger.warn(ctx, "No templates found for provided IDs");
        throw new HttpException("No templates found", HttpStatus.NOT_FOUND);
      }

      return templates;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Internal server error.";
      this.logger.error(ctx, "Failed to search templates by IDs", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @ApiOperation({
    description: "Search card templates by organization",
    summary: "Search card templates",
  })
  @ApiBody({
    description: "Search parameters",
    type: SearchDto,
  })
  @ApiResponse({
    status: HttpStatus.OK,
    type: [TemplateDto],
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: "No card templates found",
  })
  @ApiResponse({
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    description: "Internal server error",
  })
  @Post("/search")
  async searchCardTemplatesByName(
    @ContextDecorator() ctx: ContextDto,
    @Req() request,
    @Body() searchDto: SearchDto,
  ) {
    const { prefix, limit = 25 } = searchDto;

    try {
      const requestURI = `${request.protocol}://${request.get("host")}${request.originalUrl}`;
      const res = await this.templatesService.getEntities({ ctx, prefix });

      if (!res.items || res.items.length === 0) {
        this.logger.warn(ctx, `No card templates found with prefix: ${prefix}`);
        throw new HttpException("No card templates found", HttpStatus.NOT_FOUND);
      }

      return pagedCollection({
        ctx,
        requestURI,
        items: res.items,
        limit: Number(limit),
        logger: this.logger,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Internal server error.";
      this.logger.error(ctx, "Failed to search templates by name", { error });
      if (error instanceof HttpException) {
        throw error;
      }
      throw new HttpException(errorMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
