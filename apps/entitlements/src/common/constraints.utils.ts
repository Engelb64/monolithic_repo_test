import { BadRequestException, InternalServerErrorException } from "@nestjs/common";

import {
  ConstrainablePermissionGroup,
  ConstrainablePermissionGroups,
  ConstraintType,
  ConstraintTypes,
  Permission,
  PermissionGroup,
  PermissionKinds,
} from "@core/access-checker";
import { ConstraintItem, Constraints, ConstraintsInput } from "@core/entitlements-sdk";
import { ContextDto, LambdaService } from "@core/nestjs-shared";

import { CostCentersResponseSchema } from "./cost-center.schema";

const validConstrainableGroups = new Set(Object.values(ConstrainablePermissionGroups));

export const getConstraintItemMap = async (
  ctx: ContextDto,
  lambdaService: LambdaService,
  IDsMap: Map<ConstraintType, string[]>,
) => {
  const data = await Promise.all(
    [...IDsMap.entries()].map<Promise<[ConstraintType, Map<string, ConstraintItem>]>>(
      async ([constraintType, IDs]) => {
        if (IDs.length === 0) {
          return [constraintType, new Map()];
        }

        if (constraintType === ConstraintTypes.costCenter) {
          const rawCostCenters = await lambdaService.invokeLambda(ctx, "costcenters", {
            httpMethod: "POST",
            resourcePath: "/v3.0/batch/get",
            queryParams: {
              archived: true,
              orgid: ctx.user.orgID,
            },
            body: IDs,
          });

          const costCenters = CostCentersResponseSchema.safeParse(rawCostCenters);
          if (!costCenters.success) {
            throw new InternalServerErrorException("Failed to parse cost centers response");
          }

          return [constraintType, new Map(costCenters.data.map((cc) => [cc.ID, cc]))];
        }

        throw new InternalServerErrorException(
          `Unknown constraint type: ${JSON.stringify(constraintType)}`,
        );
      },
    ),
  );

  return new Map(data);
};

export const mapToConstraints = (
  constraintsInput: ConstraintsInput,
  constraintItemMap: Map<ConstraintType, Map<string, ConstraintItem>>,
) => {
  return Object.entries(constraintsInput).reduce<Constraints>(
    (constraintsAcc, [groupKey, value]) => {
      const items = value.list.reduce<ConstraintItem[]>((itemsAcc, itemID) => {
        const item = constraintItemMap.get(value.type)?.get(itemID);
        if (!item) {
          throw new BadRequestException(`Invalid ID in constraint group '${groupKey}': ${itemID}`);
        }

        itemsAcc.push(item);

        return itemsAcc;
      }, []);

      constraintsAcc[groupKey] = { type: value.type, list: items };

      return constraintsAcc;
    },
    {},
  );
};

export const validateConstrainablePermissionGroup = (
  permissionGroup: PermissionGroup,
  permissionMap: Map<PermissionGroup, Set<Permission>>,
) => {
  if (!validConstrainableGroups.has(permissionGroup as ConstrainablePermissionGroup)) {
    throw new BadRequestException(`Permission group ${permissionGroup} is not constrainable`);
  }

  const permissionsInGroup = permissionMap.get(permissionGroup as PermissionGroup);
  if (!permissionsInGroup) {
    throw new BadRequestException(`Cannot constrain ${permissionGroup} without permissions for it`);
  }

  if (permissionsInGroup.has(`${permissionGroup}.${PermissionKinds.admin}` as Permission)) {
    throw new BadRequestException(`Cannot constrain ${PermissionKinds.admin} level permissions`);
  }
};
