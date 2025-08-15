import type { IContext } from "@core/common";
import type { QuickBooksOnlineConnector } from "@core/erp-connectors/src/lib/connectors/quickbooks/QuickBooksOnlineConnector";

import { saveDataToJSON, withConnector } from "./utils";

const main = async (ctx: IContext, connector: QuickBooksOnlineConnector) => {
  const allActiveAccounts = await connector.queryAll<unknown>("Account", ctx);

  saveDataToJSON("accounts", allActiveAccounts);
};

void withConnector<QuickBooksOnlineConnector>(main, { logLevel: "info" });
