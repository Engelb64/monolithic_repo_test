import type { IContext } from "@core/common";
import { getEventStore } from "@core/dynamodb";
import { ApiResponse } from "@core/service";

import { GeneralLedgerProjector } from ".";
import type { GeneralLedgerAccount } from "../types";

type ReadGeneralLedgerInput = {
  code: string;
  orgID: string;
  glAccountID?: string;
};

async function getGeneralLedgers(orgID: string, ctx: IContext): Promise<GeneralLedgerAccount[]> {
  const eventStore = getEventStore(ctx);
  const events = await eventStore.getEvents(orgID, ctx);
  const projector = new GeneralLedgerProjector(ctx);
  const projection = await projector.project({}, events);

  return Object.values(projection);
}

export async function readGeneralLedgerCollection(
  orgID: string,
  ctx: IContext,
): Promise<GeneralLedgerAccount[]> {
  try {
    const generalLedgers = await getGeneralLedgers(orgID, ctx);

    return generalLedgers.sort((a, b) =>
      (a.code ?? "").padStart(10, "0").localeCompare((b.code ?? "").padStart(10, "0")),
    );
  } catch (error) {
    ctx.logger.error(`Error projecting General Ledger for org ${orgID}`, { error });
    throw error;
  }
}

export async function countGeneralLedger(orgID: string, ctx: IContext): Promise<number> {
  try {
    const eventStore = getEventStore(ctx);
    const events = await eventStore.getEvents(orgID, ctx);

    return events?.length || 0;
  } catch (error) {
    ctx.logger.error(`failure counting events in global entity store for org ${orgID}`, { error });
    throw error;
  }
}

export async function readGeneralLedger(
  ctx: IContext,
  { orgID, glAccountID, code }: ReadGeneralLedgerInput,
): Promise<GeneralLedgerAccount> {
  try {
    const generalLedgers = await getGeneralLedgers(orgID, ctx);
    const glAccount = generalLedgers.find(
      (account) => account.code === code || (account.ID === glAccountID && !account.isDeleted),
    );

    if (!glAccount) {
      ctx.logger.error(`GL Account not found for code ${code} in org ${orgID}`);
      throw ApiResponse.notFound();
    }

    return glAccount;
  } catch (err) {
    ctx.logger.error(`Error projecting General Ledger for org ${orgID}`, { error: err });
    throw err;
  }
}
