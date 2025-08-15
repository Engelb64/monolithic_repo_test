import _ from "lodash";
import { z } from "zod";

import { type ICardProgramInstance } from "@core/cards-sdk";
import { Organizations, type IOrganization } from "@core/center-sdk";
import type { IContext } from "@core/common";

import allCardPrograms from "./card-programs.json";

const CardProgramSchema = z.object({
  ID: z.string(),
  active: z.boolean(),
  bank: z.string().optional(),
  issueCards: z.boolean(),
  name: z.string(),
  startingNumbers: z.string(),
  type: z.string(),
});

export type CardProgram = z.infer<typeof CardProgramSchema>;

export class Service {
  static getAllCardPrograms(ctx: IContext): CardProgram[] {
    const dbEnv = process.env.CID_DB_ENV || ctx.env.toLowerCase();

    const cardPrograms = z.array(CardProgramSchema).parse(allCardPrograms[dbEnv]);

    return _.sortBy(cardPrograms, ["name"]);
  }

  static async getOrg(ctx: IContext): Promise<IOrganization> {
    return await Organizations.getOrganization(ctx.user.orgID, ctx);
  }

  static getCardProgramInstance(
    org: IOrganization,
    instanceID: string,
  ): ICardProgramInstance | undefined {
    return _.find(org.cardPrograms, (instance) => instance.ID === instanceID);
  }
}
