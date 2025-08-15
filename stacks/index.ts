import { Tags } from "aws-cdk-lib";
import { type App } from "sst/constructs";

import { AdminStack } from "./admin";
import { CardProgramsStack } from "./card-programs";
import { CommunicationPreferencesStack } from "./communication-preferences";
import { CostCentersStack } from "./costcenters";
import { FlagsStack } from "./flags";
import { GeneralLedgerStack } from "./general-ledgers";
import { NotificationsStack } from "./notifications";
import { OrganizationStack } from "./organizations";
import { env } from "./packages/environments";
import { ReceiptStack } from "./receipts";
import { RTEStack } from "./rte";
import { RTEGatewayStack } from "./rte-gateway";
import { SandboxesStack } from "./sandboxes";
import { SftpStack } from "./sftp";
import { SharedStack } from "./shared";

export const Stacks = (app: App) => {
  Tags.of(app).add("stage", String(app.stage));
  app.setDefaultFunctionProps({
    runtime: "nodejs20.x",
    architecture: "arm_64",
  });
  app.stack(AdminStack).stack(RTEGatewayStack).stack(RTEStack);

  // This is temporary as we work on migrating cloud and other stacks are in cd to prod
  if (env.CLOUD_MIGRATION) {
    app
      .stack(SharedStack)
      .stack(OrganizationStack)
      .stack(ReceiptStack)
      .stack(GeneralLedgerStack)
      .stack(CommunicationPreferencesStack)
      .stack(SandboxesStack)
      .stack(FlagsStack)
      .stack(SftpStack)
      .stack(CostCentersStack)
      .stack(CardProgramsStack)
      .stack(NotificationsStack);
  }
};
