import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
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
  ApiResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Request } from "express";

import { PaginatedRolesResponse, Role } from "@core/entitlements-sdk";
import {
  AppLogger,
  AUTHORIZER_AUTH_KEY,
  ContextDecorator,
  ContextDto,
  pagedCollection,
  RequiredRoles,
  RoleCode,
} from "@core/nestjs-shared";

import {
  GetRolesRequestDto,
  PaginatedRolesResponseDto,
  RoleDto,
  SearchRolesRequestDto,
  UpsertRoleRequestDto,
} from "./dto/role.dto";
import { RolesService } from "./roles.service";

@ApiBearerAuth(AUTHORIZER_AUTH_KEY)
@ApiServiceUnavailableResponse({ description: "Service Unavailable" })
@ApiInternalServerErrorResponse({ description: "Internal Server Error" })
@ApiBadRequestResponse({ description: "Bad Request" })
@ApiForbiddenResponse({ description: "Forbidden" })
@ApiUnauthorizedResponse({ description: "Unauthorized Request" })
@ApiTags("role")
@Controller({ path: "/v3.0/roles" })
export class RolesController {
  constructor(
    private readonly rolesService: RolesService,
    private readonly logger: AppLogger,
  ) {}

  private handleError(error: unknown): never {
    if (error instanceof HttpException) throw error;
    throw new HttpException(
      error instanceof Error ? error.message : "Internal server error.",
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  /** POST Role */
  @Post()
  @ApiOperation({ description: "Creates a new role", summary: "Create a role" })
  @ApiBody({ description: "Role object to create", type: UpsertRoleRequestDto })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Role created successfully",
    type: RoleDto,
  })
  async createRole(
    @ContextDecorator() ctx: ContextDto,
    @Body() payload: UpsertRoleRequestDto,
  ): Promise<Role> {
    try {
      this.logger.verbose(ctx, `Creating Role: ${payload.name} in ${ctx.user.orgID}`);
      return await this.rolesService.createRole(ctx, payload);
    } catch (error) {
      this.handleError(error);
    }
  }

  /** POST Create Predefined Roles */
  @ApiOperation({
    description: "Creates FM role and predefined roles for a given org ID",
    summary: "Create predefined roles",
  })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Predefined roles created successfully",
    type: [RoleDto],
  })
  @Post("/predefined")
  @RequiredRoles([RoleCode.CR])
  async createPredefinedRoles(@ContextDecorator() ctx: ContextDto): Promise<Role[]> {
    try {
      this.logger.verbose(ctx, `Creating predefined roles for org ${ctx.user.orgID}`);
      return await this.rolesService.createFMAndPreCannedRoles(ctx);
    } catch (error) {
      this.handleError(error);
    }
  }

  /** PUT Role */
  @ApiOperation({ description: "Updates a role", summary: "Update a role" })
  @ApiParam({ name: "roleid", description: "ID of the role", type: String, required: true })
  @ApiBody({ description: "Role object to update", type: UpsertRoleRequestDto })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Role updated successfully",
    type: RoleDto,
  })
  @Put(":roleid")
  async updateRole(
    @ContextDecorator() ctx: ContextDto,
    @Param("roleid") roleID: string,
    @Body() payload: UpsertRoleRequestDto,
  ): Promise<Role> {
    try {
      this.logger.verbose(ctx, `Replacing Role: ${payload.name} in ${ctx.user.orgID}`);
      return await this.rolesService.updateRole(ctx, payload, roleID);
    } catch (error) {
      this.handleError(error);
    }
  }

  /** GET All Roles with Pagination */
  @ApiOperation({
    description: "Retrieves all roles with optional filters and pagination",
    summary: "Get all roles with filters and pagination",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Paginated list of roles",
    type: PaginatedRolesResponseDto,
  })
  @Get()
  async getAllRoles(
    @ContextDecorator() ctx: ContextDto,
    @Req() request: Request,
    @Query() queryParams: GetRolesRequestDto,
  ): Promise<PaginatedRolesResponse> {
    try {
      const requestURI = `${request.protocol}://${request.get("host")}${request.originalUrl}`;
      this.logger.info(ctx, `Retrieving Roles in ${ctx.user.orgID}`);
      this.logger.verbose(ctx, `Query Params: ${JSON.stringify(queryParams)}`);

      const { query, limit = 25 } = queryParams;

      const requestPayload = {
        ctx,
        requestOptions: {
          query: query ? query.trim() : undefined,
        },
      };

      this.logger.verbose(
        ctx,
        `Parsed Request Options: ${JSON.stringify(requestPayload.requestOptions)}`,
      );

      const { items, totalCount } = await this.rolesService.getAllRoles(requestPayload);

      this.logger.info(ctx, `Retrieved ${totalCount} roles after filtering.`);

      return pagedCollection({
        ctx,
        items,
        limit,
        requestURI,
        logger: this.logger,
      });
    } catch (error) {
      this.logger.error(ctx, `Error retrieving roles: ${(error as Error).message}`, { error });

      if (error instanceof HttpException) {
        throw error;
      }

      throw new HttpException(
        error instanceof Error ? error.message : "Internal server error.",
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  @ApiOperation({
    description: "Searches for roles by ID",
    summary: "Search for roles by ID",
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "List of requested roles",
    type: [RoleDto],
  })
  @HttpCode(200)
  @Post("/search")
  async searchRoles(
    @ContextDecorator() ctx: ContextDto,
    @Body() payload: SearchRolesRequestDto,
  ): Promise<Role[]> {
    try {
      return await this.rolesService.searchRolesByIDs(ctx, payload.roleIDs);
    } catch (error) {
      this.logger.error(ctx, "Error searching roles", { error });
      this.handleError(error);
    }
  }

  /** GET Role by ID */
  @ApiOperation({ description: "Retrieves a specific role by ID", summary: "Get role by ID" })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Role retrieved successfully",
    type: RoleDto,
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: "Role not found" })
  @ApiParam({ name: "roleid", description: "ID of the role", type: String })
  @Get(":roleid")
  @HttpCode(200)
  async getRole(
    @ContextDecorator() ctx: ContextDto,
    @Param("roleid") roleID: string,
  ): Promise<Role> {
    return await this.rolesService.getRoleByID(ctx, roleID);
  }

  /** DELETE Role */
  @ApiOperation({
    description: "Deletes a role and cleans up users",
    summary: "Deletes a role and cleans up users",
  })
  @ApiParam({ name: "roleid", description: "Role id to delete", type: String })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Role deleted successfully",
  })
  @Delete(":roleid")
  async deleteRole(
    @ContextDecorator() ctx: ContextDto,
    @Param("roleid") roleID: string,
  ): Promise<string> {
    try {
      this.logger.verbose(ctx, `Deleting Role: ${roleID} in ${ctx.user.orgID}`);

      return await this.rolesService.deleteRole(ctx, roleID);
    } catch (error) {
      this.handleError(error);
    }
  }
}
