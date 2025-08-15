import { TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import { BadRequestException, HttpException, HttpStatus, Injectable } from "@nestjs/common";
import { v4 as uuidv4 } from "uuid";

import {
  ConstraintType,
  ConstraintTypes,
  Permission,
  PermissionGroup,
  PermissionKinds,
  Permissions,
  RoleCode,
} from "@core/access-checker";
import {
  Constraints,
  ConstraintsInput,
  Role,
  ROLE_CREATED_FROM_ID_HEADER,
} from "@core/entitlements-sdk";
import { MetricsService } from "@core/metric-events/src/server/gateways/nestjs";
import { AppLogger, ContextDto, LambdaService } from "@core/nestjs-shared";

import {
  getConstraintItemMap,
  mapToConstraints,
  validateConstrainablePermissionGroup,
} from "../../common/constraints.utils";
import { groupPermissions } from "../../common/permissions.utils";
import { formatRoleDto, formatRoleResponse, sortRoles } from "../../common/role-format.utils";
import {
  createDeletedGSI1SKString,
  createDeletedSKString,
  createGSI1PKString,
  createGSI1SKString,
  createPKString,
  createSKString,
} from "../../common/string.utils";
import { GSI1_INDEX, GSI1_PK_KEY, GSI1_SK_KEY, GSI1_SK_PREFIX } from "./dto/role.constants";
import { UpsertRoleRequestDto } from "./dto/role.dto";
import {
  DynamoToolboxQueryOptions,
  EntitlementsRepository,
  FilterExpression,
  IEntitlementSchema,
} from "./roles.repository";

@Injectable()
export class RolesService {
  // eslint-disable-next-line max-params
  constructor(
    private readonly entitlementsRepository: EntitlementsRepository,
    private readonly logger: AppLogger,
    private readonly metricsService: MetricsService,
    private readonly lambdaService: LambdaService,
  ) {}

  private handleError(ctx: ContextDto, action: string, error: unknown): never {
    if (error instanceof HttpException) throw error;
    this.logger.error(ctx, `Failed to ${action}`, error as Record<string, unknown>);
    throw new HttpException(
      error instanceof Error ? error.message : "Internal server error.",
      HttpStatus.INTERNAL_SERVER_ERROR,
    );
  }

  private async fetchRole(key: {
    PK: string;
    SK?: string;
    eq?: string;
    index?: string;
  }): Promise<IEntitlementSchema | undefined> {
    if (key.SK) {
      const result = await this.entitlementsRepository.entity.get({ PK: key.PK, SK: key.SK });
      return result?.Item as IEntitlementSchema | undefined;
    } else {
      const result = await this.entitlementsRepository.entity.query(key.PK, {
        index: key.index,
        eq: key.eq,
      });
      return result?.Items?.[0] as IEntitlementSchema | undefined;
    }
  }

  private validatePermissions(
    permissions: Permission[] = [],
  ): Map<PermissionGroup, Set<Permission>> {
    const groupedPermissions = groupPermissions(permissions);

    for (const [permissionGroup, permissionsInGroup] of groupedPermissions) {
      if (
        permissionsInGroup.has(`${permissionGroup}.${PermissionKinds.admin}` as Permission) &&
        permissionsInGroup.size > 1
      ) {
        throw new BadRequestException(
          `Cannot have other permissions with ${PermissionKinds.admin} permission in group ${permissionGroup}`,
        );
      }

      const permissionGroupConfig = Permissions[permissionGroup];

      if (
        PermissionKinds.edit in permissionGroupConfig &&
        !permissionsInGroup.has(permissionGroupConfig.edit) &&
        [...permissionsInGroup.values()].some((permission) =>
          permission.startsWith(`${permissionGroup}.${PermissionKinds.action}`),
        )
      ) {
        throw new BadRequestException(
          `Cannot have ${PermissionKinds.action} permissions without ${PermissionKinds.edit} permission in group ${permissionGroup}`,
        );
      }
    }

    return groupedPermissions;
  }

  private async validateConstraints(
    ctx: ContextDto,
    permissionMap: Map<PermissionGroup, Set<Permission>>,
    constraintsInput: ConstraintsInput = {},
  ): Promise<Constraints> {
    const IDsMap = Object.entries(constraintsInput).reduce(
      (acc, [permissionGroup, groupConstraint]) => {
        validateConstrainablePermissionGroup(permissionGroup as PermissionGroup, permissionMap);

        const IDsSet = new Set<string>([
          ...(acc.get(groupConstraint.type) ?? []),
          ...groupConstraint.list,
        ]);

        acc.set(groupConstraint.type, [...IDsSet]);

        return acc;
      },
      new Map<ConstraintType, string[]>(),
    );

    const constraintItemMap = await getConstraintItemMap(ctx, this.lambdaService, IDsMap);

    return mapToConstraints(constraintsInput, constraintItemMap);
  }

  private logAction(ctx: ContextDto, action: string, name: string): void {
    this.logger.verbose(ctx, `${action} Role: ${name ?? "unknown"} in ${ctx.user.orgID}`);
  }

  public createRole = async (ctx: ContextDto, roleDto: UpsertRoleRequestDto): Promise<Role> => {
    const { name, permissions = [], constraints: constraintsInput } = roleDto;
    const { ID, orgID } = ctx.user;

    if (!name || !orgID) {
      throw new BadRequestException("Role name and orgID are required");
    }

    if (
      await this.fetchRole({
        PK: createPKString(orgID),
        index: GSI1_INDEX,
        eq: createGSI1SKString(name),
      })
    ) {
      throw new BadRequestException(`Role with name: ${name}, already exists`);
    }

    const permissionMap = this.validatePermissions(permissions);
    const constraints = await this.validateConstraints(ctx, permissionMap, constraintsInput);

    const roleID = uuidv4();
    const timestamp = new Date().toISOString();

    const record: IEntitlementSchema = {
      PK: createPKString(orgID),
      SK: createSKString(roleID),
      [GSI1_PK_KEY]: createPKString(orgID),
      [GSI1_SK_KEY]: createGSI1SKString(name),
      name,
      orgID,
      roleID,
      permissions,
      constraints,
      isCustom: true,
      deletedAt: null,
      userPreviews: [],
      userCount: 0,
      createdAt: timestamp,
      modifiedAt: timestamp,
    };

    try {
      this.logAction(ctx, "Creating", name);
      await this.entitlementsRepository.entity.put<IEntitlementSchema>(record, {
        conditions: { attr: GSI1_SK_KEY, exists: false },
      });

      let originalRole: IEntitlementSchema | undefined;
      const originalRoleID = ctx.headers?.[ROLE_CREATED_FROM_ID_HEADER];
      if (originalRoleID) {
        originalRole = await this.fetchRole({
          PK: createPKString(orgID),
          SK: createSKString(originalRoleID),
        });
      }

      this.metricsService.roleCreated(ID, {
        "role id": roleID,
        "role name": name,
        "role creation method": originalRole ? "duplicated" : "manual",
        "role created from id": originalRole ? originalRole.roleID : undefined,
        "role created from name": originalRole ? originalRole.name : undefined,
      });

      return formatRoleResponse(record);
    } catch (error) {
      this.handleError(ctx, "create role", error);
    }
  };

  public async updateRole(
    ctx: ContextDto,
    role: UpsertRoleRequestDto,
    roleID: string,
  ): Promise<Role> {
    if (roleID === (RoleCode.FM as string)) {
      this.logger.error(ctx, "cannot delete Admin role");

      throw "cannot delete Admin role";
    }

    const { name, permissions, constraints: constraintsInput } = role;
    const { orgID, ID } = ctx.user;
    const PK = createPKString(orgID);
    const SK = createSKString(roleID);
    const GSI1_SK = createGSI1SKString(name);

    const existingRole = await this.fetchRole({ PK, SK });
    if (!existingRole) {
      throw new BadRequestException(`Role with ID: ${roleID} not found`);
    }

    if (
      existingRole.name !== name &&
      (await this.fetchRole({ PK, index: GSI1_INDEX, eq: GSI1_SK }))
    ) {
      throw new BadRequestException(`Role with name: "${name}" already exists`);
    }

    const permissionMap = this.validatePermissions(permissions);
    const constraints = await this.validateConstraints(ctx, permissionMap, constraintsInput);

    const updatedRole: IEntitlementSchema = {
      ...existingRole,
      name,
      permissions,
      constraints,
      isCustom: true,
    };

    const formattedRole = formatRoleDto({ ...updatedRole });

    try {
      this.logAction(ctx, "Updating", name);
      await this.entitlementsRepository.entity.put(formattedRole);

      this.metricsService.roleEdited(ID, {
        "role id": roleID,
        "role name": name,
      });

      return formatRoleResponse(updatedRole);
    } catch (error) {
      this.handleError(ctx, "update role", error);
    }
  }

  public getRoleByID = async (ctx: ContextDto, roleID: string): Promise<Role> => {
    const role = await this.fetchRole({
      PK: createPKString(ctx.user.orgID),
      SK: createSKString(roleID),
    });

    if (!role) {
      throw new BadRequestException(`Role with ID "${roleID}" not found`);
    }

    return formatRoleResponse(role);
  };

  public async getAllRoles({
    ctx,
    requestOptions,
  }: {
    ctx: ContextDto;
    requestOptions?: {
      query?: string;
    };
  }): Promise<{ items: Role[]; totalCount: number }> {
    this.logger.info(ctx, `Fetching all roles for org ${ctx.user.orgID}`);
    this.logger.verbose(ctx, `Request Options: ${JSON.stringify(requestOptions)}`);
    let lastEvaluatedKey: Record<string, unknown> | undefined = undefined;
    let allItems: Role[] = [];

    // Define filters for non-index attributes
    const filters: FilterExpression[] = [{ attr: "deletedAt", exists: false }];

    const queryOptions: DynamoToolboxQueryOptions = {
      index: GSI1_INDEX,
      beginsWith: GSI1_SK_PREFIX,
      reverse: true,
      filters,
    };

    do {
      this.logger.verbose(ctx, `Query Options: ${JSON.stringify(queryOptions)}`);

      const { Items: rawItems = [], LastEvaluatedKey } =
        await this.entitlementsRepository.entity.query(createPKString(ctx.user.orgID), {
          ...queryOptions,
          startKey: lastEvaluatedKey,
        });

      const formattedItems: Role[] = rawItems.map((item) =>
        formatRoleResponse(item as IEntitlementSchema),
      );

      allItems = [...allItems, ...formattedItems];
      lastEvaluatedKey = LastEvaluatedKey;
    } while (lastEvaluatedKey);

    this.logger.verbose(ctx, `Total roles retrieved before filtering: ${allItems.length}`);

    // Filter roles by query so we avoid scanning the entire table
    if (requestOptions?.query) {
      const searchQuery = requestOptions.query.toLowerCase();
      this.logger.verbose(ctx, `Filtering roles with query: "${searchQuery}"`);
      allItems = allItems.filter((role) => role.name.toLowerCase().includes(searchQuery));
      this.logger.verbose(
        ctx,
        `Applied query filter ("${requestOptions.query}"), matched ${allItems.length} roles.`,
      );
    }

    this.logger.verbose(ctx, `Returning ${allItems.length} roles after filtering.`);

    return { items: sortRoles(allItems), totalCount: allItems.length };
  }

  public async searchRolesByIDs(ctx: ContextDto, roleIDs: string[]): Promise<Role[]> {
    const keys = roleIDs.map((roleID) =>
      this.entitlementsRepository.entity.getBatch({
        PK: createPKString(ctx.user.orgID),
        SK: createSKString(roleID),
      }),
    );

    const roles: IEntitlementSchema[] = [];

    const initialResult = await this.entitlementsRepository.table.batchGet(keys, {
      consistent: true,
    });

    roles.push(...(initialResult?.Responses?.[this.entitlementsRepository.tableName] ?? []));

    let next = initialResult?.next;
    while (next) {
      const result = await next();

      roles.push(...(result?.Responses?.[this.entitlementsRepository.tableName] ?? []));

      next = result?.next;
    }

    return roles.map((role) => formatRoleResponse(role));
  }

  async deleteRole(ctx: ContextDto, roleID: string): Promise<string> {
    if (roleID === (RoleCode.FM as string)) {
      this.logger.error(ctx, "cannot delete Admin role");

      throw "cannot delete Admin role";
    }

    const {
      user: { ID },
    } = ctx;
    const PK = createPKString(ctx.user.orgID);
    const SK = createSKString(roleID);

    const role = await this.fetchRole({
      PK,
      SK,
    });

    if (!role) {
      throw new BadRequestException(`Role with ID: ${roleID} not found`);
    }

    role.SK = createDeletedSKString(roleID);
    role[GSI1_SK_KEY] = createDeletedGSI1SKString(role.name);
    role.deletedAt = new Date().toISOString();

    await this.entitlementsRepository.table.transactWrite([
      this.entitlementsRepository.entity.deleteTransaction({
        PK,
        SK,
      }),
      this.entitlementsRepository.entity.putTransaction(role),
    ]);

    this.metricsService.roleDeleted(ID, {
      "role id": roleID,
      "role name": role.name,
    });

    return "role deleted";
  }

  async updateCostCenter({
    ctx,
    orgID,
    costCenterID,
    newName,
    archived,
  }: {
    archived: boolean;
    costCenterID: string;
    ctx: ContextDto;
    newName: string;
    orgID: string;
  }): Promise<string> {
    const PK = `ORG#${orgID}`;

    const getOrgRoles = await this.entitlementsRepository.entity.query(PK);

    const transactionItems: TransactWriteCommandInput["TransactItems"] = [];

    getOrgRoles.Items?.forEach((item) => {
      let needsUpdate = false;

      const itemCpy = item as IEntitlementSchema;

      for (const key in itemCpy.constraints) {
        if (itemCpy.constraints[key].type === ConstraintTypes.costCenter) {
          itemCpy.constraints[key].list = itemCpy.constraints[key].list.map((costcenter) => {
            if (costcenter.ID !== costCenterID) return costcenter;
            needsUpdate = true;
            return { ID: costCenterID, name: newName, archived };
          });
        }
      }

      if (needsUpdate) {
        transactionItems.push(
          this.entitlementsRepository.entity.updateTransaction({
            PK: itemCpy.PK,
            SK: item.SK,
            constraints: itemCpy.constraints,
          }),
        );
      }
    });

    this.logger.verbose(ctx, "transaction items: ", { transactionItems });

    // Function to execute transactions in chunks of 100
    while (transactionItems.length) {
      const chunk = transactionItems.splice(0, 100);
      await this.entitlementsRepository.table.transactWrite(chunk);
    }

    return "cost center names updated";
  }

  async createFMAndPreCannedRoles(ctx: ContextDto): Promise<Role[]> {
    const predefinedRoles = [
      { roleID: RoleCode.FM, name: "Admin", permissions: [] },
      {
        name: "Bookkeeper",
        permissions: [
          Permissions.expenses.read,
          Permissions.expensehubreports.action.export,
          Permissions.expensehubreports.action.erpsync,
          Permissions.account.read,
          Permissions.costcenters.read,
          Permissions.fields.read,
          Permissions.expensetypes.read,
          Permissions.generalledger.read,
        ],
      },
      {
        name: "Auditor",
        permissions: [
          Permissions.expenses.read,
          Permissions.expensehubreports.action.export,
          Permissions.expensehubreports.action.erpsync,
          Permissions.account.read,
        ],
      },
      {
        name: "IT",
        permissions: [
          Permissions.costcenters.read,
          Permissions.fields.read,
          Permissions.expensetypes.read,
          Permissions.generalledger.read,
          Permissions.hrc.admin,
          Permissions.integrations.admin,
          Permissions.sso.admin,
          Permissions.sftp.admin,
        ],
      },
      {
        name: "Card Manager",
        permissions: [Permissions.cards.admin],
      },
      {
        name: "Team Manager",
        permissions: [Permissions.users.admin, Permissions.entitlements.admin],
      },
    ];

    const createdPreCannedRoles: Role[] = [];
    const transactionItems: TransactWriteCommandInput["TransactItems"] = [];

    for (const role of predefinedRoles) {
      const roleID = role.roleID || uuidv4();
      const createdRole = {
        PK: createPKString(ctx.user.orgID),
        SK: createSKString(roleID),
        [GSI1_PK_KEY]: createGSI1PKString(ctx.user.orgID),
        [GSI1_SK_KEY]: createGSI1SKString(role.name),
        orgID: ctx.user.orgID,
        name: role.name,
        roleID,
        permissions: role.permissions as Permission[],
        isCustom: false,
        deletedAt: null,
        userPreviews: [],
        userCount: 0,
        createdAt: new Date().toISOString(),
        modifiedAt: new Date().toISOString(),
      };

      transactionItems.push(this.entitlementsRepository.entity.putTransaction(createdRole));
      createdPreCannedRoles.push(formatRoleResponse(createdRole));
    }

    try {
      if (transactionItems.length > 0) {
        await this.entitlementsRepository.table.transactWrite(transactionItems);
      }
    } catch (error) {
      this.handleError(ctx, "create predefined roles", error);
    }

    return createdPreCannedRoles;
  }
}
