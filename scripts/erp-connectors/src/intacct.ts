import type { IContext } from "@core/common";
import type { IntacctERPConnectorV2 } from "@core/erp-connectors/src/lib/connectors/intacct/IntacctERPConnectorV2";

import { saveDataToJSON, withConnector } from "./utils";

const main = async (ctx: IContext, connector: IntacctERPConnectorV2) => {
  const allActiveAccounts = await connector.getAccounts(ctx);

  saveDataToJSON("accounts", allActiveAccounts);
};

void withConnector<IntacctERPConnectorV2>(main, { logLevel: "info" });
