import type { IContext } from "@core/common";
import type { NetSuiteConnectorV2 } from "@core/erp-connectors/src/lib/connectors/netsuite/NetSuiteConnectorV2";

import { saveDataToJSON, withConnector } from "./utils";

const main = async (ctx: IContext, connector: NetSuiteConnectorV2) => {
  const allActiveAccounts = await connector.getAccounts(ctx);

  saveDataToJSON("accounts", allActiveAccounts);
};

void withConnector<NetSuiteConnectorV2>(main, { logLevel: "info" });
