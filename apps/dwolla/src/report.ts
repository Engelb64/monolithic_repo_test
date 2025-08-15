import type { Document } from "mongodb";

import { Organizations } from "@core/center-sdk";
import { ApiResponse, CIDError, UserAdapter, type IContext } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";

import { Dwolla } from "./dwolla";
import { MongoDwollaTransfer } from "./MongoDwollaTransfer";
import type { IFundingSourceItem } from "./types";

const USERS_TABLE = "UsersMapping";

export class Report {
  public static async getExpensesForReport(
    ctx: IContext,
    { orgIDs, from, to }: { from: Date; orgIDs: string[]; to: Date },
  ) {
    const mongo = new MongoDwollaTransfer(ctx);
    const expenses: Document[] = [];
    for (const orgID of orgIDs) {
      const items = await mongo.findExpensesForReport({ orgID, from, to });
      ctx.logger.verbose(`${orgID} has ${items.length} reimburseable expenses`);
      expenses.push(...items);
    }
    return expenses;
  }

  public static async getUsersForReport(orgIDs: string[], ctx: IContext) {
    const usersList = [];
    for (const orgID of orgIDs) {
      const org = await Organizations.getOrganization(orgID, ctx, true);
      let users: any = await this.getUsersByOrgID(orgID, ctx);
      users = UserAdapter.transformUsers(users);

      for (const user of users) {
        let fundingSource: IFundingSourceItem | undefined = undefined;

        if (!!user?.integrationInfo?.dwolla && !!org.partnerFields?.dwolla) {
          const orgPolicy = org.partnerFields?.dwolla?.isDirectReimbursable ? "direct" : "indirect";
          const orgFundingSource = await Dwolla.listFundingSources(
            org.partnerFields?.dwolla?.customerID,
            ctx,
          )
            .then((res) =>
              res.body
                ? res?.body?.find(
                    (source) => source && source.type === "bank" && source.removed === false,
                  )
                : null,
            )
            .catch((err) => {
              ctx.logger.error("Error getting Org funding sources for report: ", err);
              throw err;
            });

          if (user?.integrationInfo?.dwolla?.externalID) {
            fundingSource = await Dwolla.listFundingSources(
              user?.integrationInfo?.dwolla?.externalID,
              ctx,
            )
              .then((res) =>
                res.body ? res?.body?.find((source) => source && source.removed === false) : null,
              )
              .catch((err) => {
                ctx.logger.error("Error getting User funding sources for report: ", err);
                throw err;
              });
          }

          // Remove possible existing comma in Org's name to prevent cell shift in report CSV
          const orgName = () => {
            const nameParts = org.name.split(",");
            if (nameParts.length > 1) {
              return nameParts.join("");
            }
            return nameParts[0];
          };

          const row = [
            user.key,
            `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim(),
            typeof fundingSource?.status === "string" ? fundingSource?.status : "no bank account",
            user.reimbursementPolicy === "indirect" ? user.reimbursementPolicy : orgPolicy,
            orgID,
            orgName(),
            orgPolicy,
            typeof orgFundingSource?.status === "string"
              ? orgFundingSource?.status
              : "no bank account",
          ];
          // @ts-expect-error TS2345
          usersList.push(row);
        }
      }
    }
    return usersList;
  }

  public static async getUsersByOrgID(orgID: string, ctx: IContext): Promise<IDBEventItem[]> {
    ctx.logger.verbose(`Getting users from DB by orgID: ${orgID}`);
    // @ts-expect-error TS18048
    const db = ctx.params.dbClient;

    try {
      const usersData = await db.read(USERS_TABLE, "orgID-index", {
        orgID,
      });
      return usersData;
    } catch (err) {
      ctx.logger.error("Error getting users from table!", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }
}
