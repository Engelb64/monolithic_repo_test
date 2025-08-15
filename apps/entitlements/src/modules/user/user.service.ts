import { TransactWriteCommandInput } from "@aws-sdk/lib-dynamodb";
import { Injectable } from "@nestjs/common";

import { UserPreview } from "@core/entitlements-sdk";
import { AppLogger, ContextDto, LambdaService } from "@core/nestjs-shared";

import { EntitlementsRepository, IEntitlementSchema } from "../roles/roles.repository";
import { SyncUserRolesRequestDto } from "./dto/user.dto";
import {
  IEntitlementBaseUserSchema,
  IEntitlementUserSchema,
  IUpdateEntitlementUserSchema,
  UserRepository,
} from "./user.repository";

@Injectable()
export class UserService {
  // eslint-disable-next-line max-params
  constructor(
    private readonly userRepository: UserRepository,
    private readonly entitlementsRepository: EntitlementsRepository,
    private readonly logger: AppLogger,
    private readonly lambdaService: LambdaService,
  ) {}

  async deleteRoleUsers(ctx: ContextDto, orgID: string, roleID: string): Promise<string> {
    const beginsWithRoleRecords = await this.getAllRoleUserRecords({ ctx, orgID, roleID });

    const transactionItems: TransactWriteCommandInput["TransactItems"] = [];

    const PK = `ORG#${orgID}`;

    const deleteRecordUserIDs = beginsWithRoleRecords.reduce<string[]>((acc, item) => {
      if (item.userID) {
        acc.push(item.userID);

        transactionItems.push(
          this.userRepository.entity.deleteTransaction({
            PK,
            SK: item.SK,
          }),
        );

        return acc;
      }

      return acc;
    }, []);

    await this.entitlementsRepository.table.transactWrite(transactionItems);

    const body = {
      orgID,
      users: deleteRecordUserIDs,
      roleID,
      includeArchived: true,
    };
    const params = {
      httpMethod: "PUT",
      resourcePath: "/v3.0/bulk/removerole/private",
      body,
    };

    await this.lambdaService.invokeLambda(ctx, "users", params);

    return "role deleted";
  }

  async getAllRoleUserRecords({
    ctx,
    orgID,
    roleID,
    lastKey = undefined,
  }: {
    ctx: ContextDto;
    orgID: string;
    roleID: string;
    lastKey?: string;
  }) {
    let lastKeyCpy = lastKey;
    const PK = `ORG#${orgID}`;

    const allItems: any[] = [];

    try {
      let result;
      do {
        result = await this.userRepository.table.query(PK, {
          beginsWith: `ROLE#${roleID}`,
          limit: 1000, // Set a batch size
          startKey: lastKeyCpy,
        });

        allItems.push(...result.Items);

        // If there are more records, continue fetching
        lastKeyCpy = result.lastKey;
      } while (result.lastKeyCpy); // Keep querying until lastKey is null
      return allItems;
    } catch (error) {
      this.logger.error(ctx, "Error querying for all roles", { error });
      throw error;
    }
  }

  async handleArchivedUser(user: SyncUserRolesRequestDto): Promise<string> {
    // if user was archived, we should delete all user role records for that user and remove them from all roles, including ones they were stamped on
    const roleRecords: IEntitlementSchema[] = await this.getRolesByUserId(user.orgId, user.id);

    await this.removeUserFromRoles(user, roleRecords, true);

    return "archived user removed";
  }

  async getAddedRoleRecords(user: SyncUserRolesRequestDto, oldSet: Set<string>): Promise<any[]> {
    const addedRolesBatchParams = user.roles?.reduce<any[]>((acc, roleId) => {
      if (!oldSet.has(roleId)) {
        acc.push(
          this.entitlementsRepository.entity.getBatch({
            PK: `ORG#${user.orgId}`,
            SK: `ROLE#${roleId}`,
          }),
        );
      }

      return acc;
    }, []);

    if (!addedRolesBatchParams?.length) return [];

    const addedRoleRecords =
      await this.entitlementsRepository.table.batchGet(addedRolesBatchParams);

    if (!addedRoleRecords.Responses?.[this.entitlementsRepository.table.name]) return [];

    return addedRoleRecords.Responses?.[this.entitlementsRepository.table.name];
  }

  async addUserToRoles(
    user: SyncUserRolesRequestDto,
    roles: IEntitlementSchema[],
    executeTransaction: boolean,
  ): Promise<TransactWriteCommandInput["TransactItems"]> {
    const transactionItems: TransactWriteCommandInput["TransactItems"] = [];

    roles.forEach((role) => {
      const roleId = parseIDFromSK(role.SK);
      const dbUserRoleRecord: IEntitlementUserSchema = {
        PK: `ORG#${user.orgId}`,
        SK: `ROLE#${roleId}#USER#${user.id}`,
        "GSI2-PK": `ORG#${user.orgId}`,
        "GSI2-SK": `USER#${user.id}#ROLE#${roleId}`,
        firstName: user.firstName,
        lastName: user.lastName,
        orgID: user.orgId,
        userID: user.id,
      };

      // check if userPreviews of each addedRole has less than 2 users, if so, add this current user
      role.userPreviews = role.userPreviews || ([] as UserPreview[]);
      if (role.userPreviews.length < 2) {
        role.userPreviews.push({
          firstName: user.firstName,
          lastName: user.lastName,
          userID: user.id,
          avatarBackgroundColor: user.avatarBackgroundColor,
        });
      }

      transactionItems.push(
        this.userRepository.entity.putTransaction(dbUserRoleRecord),
        this.entitlementsRepository.entity.updateTransaction(
          {
            PK: `ORG#${user.orgId}`,
            SK: `ROLE#${roleId}`,
            userCount: { $add: 1 },
            userPreviews: role.userPreviews,
            modifiedAt: undefined,
          },
          {
            conditions: { attr: "PK", exists: true }, // Ensure the item exists before updating
          },
        ),
      );
    });

    if (executeTransaction && transactionItems.length) {
      await this.entitlementsRepository.table.transactWrite(transactionItems);

      return transactionItems;
    }

    return transactionItems;
  }

  async removeUserFromRoles(
    user: SyncUserRolesRequestDto,
    roles: IEntitlementSchema[],
    executeTransaction: boolean,
  ): Promise<TransactWriteCommandInput["TransactItems"]> {
    const transactionItems: TransactWriteCommandInput["TransactItems"] = [];

    const removeRolesMap = roles.map(async (role) => {
      const roleId = parseIDFromSK(role.SK);

      const dbUser: IEntitlementBaseUserSchema = {
        PK: `ORG#${user.orgId}`,
        SK: `ROLE#${roleId}#USER#${user.id}`,
      };

      // check if userPreviews of each deletedRole has current user, if so, remove current user and query for a new user to populate userPreview
      // we have to do this query here in order to update everything in one transaction
      // if user in userPreviews, remove from role.
      // query for other user that has role (limit 1)
      // find user that is not current user and not currently in userPreviews for role
      // add them to userPreviews
      // add role to transaction
      if (role.userPreviews?.some((usr) => usr.userID === user.id)) {
        role.userPreviews = role.userPreviews.filter((usr) => usr.userID !== user.id);

        const userRecords = await this.userRepository.table.query(role.PK, {
          beginsWith: `ROLE#${roleId}USER#`,
          limit: 1,
          filters: { attr: "userID", ne: user.id },
        });

        if (userRecords.Items?.length && userRecords.Items?.[0]) {
          const onlyItem = userRecords.Items?.[0];

          role.userPreviews.push({
            firstName: onlyItem.firstName,
            lastName: onlyItem.lastName,
            userID: onlyItem.userID,
            avatarBackgroundColor: onlyItem.avatarBackgroundColor,
          });
        }
      }

      transactionItems.push(
        this.userRepository.entity.deleteTransaction(dbUser),
        this.entitlementsRepository.entity.updateTransaction(
          {
            PK: `ORG#${user.orgId}`,
            SK: `ROLE#${roleId}`,
            userCount: { $add: -1 },
            userPreviews: role.userPreviews,
            modifiedAt: undefined,
          },
          { conditions: { attr: "PK", exists: true } }, // Ensure the item exists before updating
        ),
      );
    });

    await Promise.all(removeRolesMap);

    if (executeTransaction && transactionItems.length) {
      await this.entitlementsRepository.table.transactWrite(transactionItems);

      return transactionItems;
    }

    return transactionItems;
  }

  async updateRolesForUser(
    user: SyncUserRolesRequestDto,
    roles: IEntitlementSchema[],
    executeTransaction: boolean,
  ): Promise<TransactWriteCommandInput["TransactItems"]> {
    const transactionItems: TransactWriteCommandInput["TransactItems"] = [];

    roles.forEach((role) => {
      const roleId = parseIDFromSK(role.SK);

      const dbUserRoleRecord: IUpdateEntitlementUserSchema = {
        PK: `ORG#${user.orgId}`,
        SK: `ROLE#${roleId}#USER#${user.id}`,
        firstName: user.firstName,
        lastName: user.lastName,
        orgID: user.orgId,
      };

      role.userPreviews = role.userPreviews?.map((usrPreview) => {
        if (
          usrPreview.userID === user.id &&
          (usrPreview.firstName !== user.firstName || usrPreview.lastName !== user.lastName)
        ) {
          return {
            firstName: user.firstName,
            lastName: user.lastName,
            userID: user.id,
            avatarBackgroundColor: user.avatarBackgroundColor,
          };
        }

        return usrPreview;
      });

      transactionItems.push(
        this.userRepository.entity.updateTransaction(dbUserRoleRecord),
        this.entitlementsRepository.entity.updateTransaction(
          {
            PK: `ORG#${user.orgId}`,
            SK: `ROLE#${roleId}`,
            userPreviews: role.userPreviews,
            modifiedAt: undefined,
          },
          {
            conditions: { attr: "PK", exists: true }, // Ensure the item exists before updating
          },
        ),
      );
    });

    if (executeTransaction && transactionItems.length) {
      await this.entitlementsRepository.table.transactWrite(transactionItems);

      return transactionItems;
    }

    return transactionItems;
  }

  async getRolesByUserId(orgId: string, userId: string): Promise<IEntitlementSchema[]> {
    const getRecords = {
      PK: `ORG#${orgId}`,
      SK: `USER#${userId}`, // beginsWith
    };

    const userRecords = await this.userRepository.table.query(getRecords.PK, {
      index: "GSI2",
      beginsWith: `USER#${userId}`,
    });

    if (userRecords.Items?.length) {
      const roleKeys = userRecords.Items?.map((record) => {
        return this.entitlementsRepository.entity.getBatch({
          PK: `ORG#${record.orgID}`,
          SK: `ROLE#${record.SK.split("#")[1]}`,
        });
      });

      const batchGet = await this.entitlementsRepository.table.batchGet(roleKeys);

      const results = batchGet.Responses?.[this.entitlementsRepository.table.name];

      if (results.length) {
        return results;
      }
    }

    return [];
  }

  async syncUserRoles(ctx: ContextDto, user: SyncUserRolesRequestDto): Promise<string> {
    this.logger.verbose(ctx, "user input: ", { user });

    if (user.archived) {
      this.logger.verbose(ctx, "user is archived. removing from roles", { user });
      return this.handleArchivedUser(user);
    }

    // get roles for user
    // use gsi to get list of user's roles: ORG#ID USER#ID#ROLE#ID
    // use list to get all roles
    const roleRecords: IEntitlementSchema[] = await this.getRolesByUserId(user.orgId, user.id);
    // if empty, no user records were found which is questionable. We should be adding user role record on user create. potentially this function could be called for that as well.

    const newSet = new Set(user.roles);
    const oldSet = new Set(roleRecords.map((record) => parseIDFromSK(record.SK)));

    const { removedRoles, updatedRoles } = roleRecords.reduce<{
      removedRoles: IEntitlementSchema[];
      updatedRoles: IEntitlementSchema[];
    }>(
      (acc, record) => {
        const roleId = parseIDFromSK(record.SK); // Extract the role ID from SK
        if (newSet.has(roleId) && oldSet.has(roleId)) {
          acc.updatedRoles.push({
            ...record, // Include other properties from the record
          });
        } else {
          acc.removedRoles.push({
            ...record, // Include other properties from the record
          });
        }
        return acc;
      },
      { removedRoles: [], updatedRoles: [] },
    );

    const transactionItems: TransactWriteCommandInput["TransactItems"] = [];

    ///////////////////////// ADD TO ROLES SECTION //////////////////////////////////
    // Add roles that exist in user.roles but are not in roleRecords

    const addedRolesResponses = await this.getAddedRoleRecords(user, oldSet);

    if (addedRolesResponses.length) {
      const addedRolesTransactionItems = await this.addUserToRoles(
        user,
        addedRolesResponses,
        false,
      );

      if (addedRolesTransactionItems?.length) {
        transactionItems.push(...addedRolesTransactionItems);
      }
    }

    ///////////////////////// REMOVE FROM ROLES SECTION //////////////////////////////////

    if (removedRoles.length) {
      const removedRolesTransactionItems = await this.removeUserFromRoles(
        user,
        removedRoles,
        false,
      );

      if (removedRolesTransactionItems?.length) {
        transactionItems.push(...removedRolesTransactionItems);
      }
    }

    ///////////////////////// UPDATE ROLES SECTION //////////////////////////////////

    if (updatedRoles.length) {
      const updatedRolesTransactionItems = await this.updateRolesForUser(user, updatedRoles, false);

      if (updatedRolesTransactionItems?.length) {
        transactionItems.push(...updatedRolesTransactionItems);
      }
    }

    /////////////////////////////////////////////////////////////////////////////////

    if (transactionItems.length) {
      this.logger.verbose(ctx, "transactionItems: ", { transactionItems });
      await this.entitlementsRepository.table.transactWrite(transactionItems);
    }

    return "user roles synced";
  }
}

export const parseIDFromSK = (sk: string): string => {
  const id = sk.split("#")?.[1];

  if (!id) {
    throw "ID not found on SK";
  }

  return id;
};
