import _ from "lodash";

import type { IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";

import { IntacctERPConnectorV2 } from "../intacct/IntacctERPConnectorV2";
import { NetSuiteConnectorV2 } from "../netsuite/NetSuiteConnectorV2";
import { QuickBooksOnlineConnector } from "../quickbooks/QuickBooksOnlineConnector";
import type { Connector } from "./Connector";
import type {
  IConnectorBaseConfig,
  IConnectorInfo,
  IConnectorInstanceConfig,
} from "./IConnectorInfo";

//NOTE: As you create a new connector class, add it to the map below in the format:
//
//      {ERP Type Code}: {ERP Connector Class}
//
const connectorMap = {
  intacct: IntacctERPConnectorV2,
  netsuite: NetSuiteConnectorV2,
  quickbooks: QuickBooksOnlineConnector,
  quickbooksnp: QuickBooksOnlineConnector,
};

export class Connectors {
  static async disconnect(connectorID: string, ctx: IContext): Promise<any> {
    //To "disconnect", we will delete the access tokens from Secrets Manager, and then
    //mark the connector instance as disconnected. This is enough to force the user to
    //reauthenticate if they want to reconnect.
    const connector = await Connectors.getByID(connectorID, ctx);
    await connector.disconnect(ctx);
  }

  static async getActiveConnector(
    ctx: IContext,
    orgID: string = ctx.user.orgID,
  ): Promise<Connector> {
    const connectorInfo = await Connectors.getConfigs(orgID, null, ctx);
    const connectedConnectors = connectorInfo.filter((info) => info.connected);
    if ((connectedConnectors?.length ?? 0) === 0) throw new Error("No active connector found.");
    return Connectors.getInstance(ctx, connectedConnectors[0]);
  }

  static getInstance<T extends Connector>(ctx: IContext, connectorInfo?: IConnectorInfo): T {
    if (!connectorInfo) throw new Error("Missing connectorInfo.");

    const connector = connectorMap[connectorInfo.type];
    if (!connector) throw new Error(`${connectorInfo.type} is not a valid ERP type constant.`);

    return new connector(connectorInfo);
  }

  static async getByID(ID: string, ctx: IContext): Promise<Connector> {
    ctx.logger.verbose(`Getting configurations for connector base and instance with ID ${ID}.`);

    const allConnectorBaseConfigs = await getDBClient(ctx).read<IConnectorBaseConfig>("Connectors");
    const connectorInstanceConfig = await getDBClient(ctx).get<IConnectorInstanceConfig>(
      "ConnectorInstances",
      {
        ID,
      },
    );

    ctx.logger.verbose("Merging configurations for connector base and instance.", [
      allConnectorBaseConfigs,
      connectorInstanceConfig,
    ]);

    const configs = Connectors.mergeConfigs(allConnectorBaseConfigs, [connectorInstanceConfig]);
    const config = configs?.find((c) => c.ID === ID);

    return Connectors.getInstance(ctx, config);
  }

  static async getByType<T extends Connector>(
    connectorTypeCode: string | undefined,
    ctx: IContext,
  ): Promise<T> {
    const connectorInfo = await Connectors.getConfigs(ctx.user.orgID, connectorTypeCode, ctx);
    return Connectors.getInstance<T>(ctx, connectorInfo[0]);
  }

  static async getConfigs(
    orgID: string,
    erpType: string | null | undefined,
    ctx: IContext,
  ): Promise<IConnectorInfo[]> {
    let allConnectorBaseConfigs: IConnectorBaseConfig[] | null = null;
    const connectorInstanceConfigs = await getDBClient(ctx).read<IConnectorInstanceConfig>(
      "ConnectorInstances",
      {
        indexName: "orgID-index",
        key: {
          orgID,
        },
      },
    );
    allConnectorBaseConfigs = await (erpType
      ? getDBClient(ctx).read<IConnectorBaseConfig>("Connectors", {
          indexName: "type-index",
          key: {
            type: erpType,
          },
        })
      : getDBClient(ctx).read<IConnectorBaseConfig>("Connectors"));

    const configs = Connectors.mergeConfigs(allConnectorBaseConfigs, connectorInstanceConfigs);
    ctx.logger.verbose("Connector configurations retrieved successfully.");

    return configs;
  }

  static mergeConfigs(
    sharedConfigs: IConnectorBaseConfig[],
    instanceConfigs: IConnectorInstanceConfig[] = [],
  ): IConnectorInfo[] {
    const allSharedConfigs = structuredClone(sharedConfigs) as IConnectorInfo[];

    instanceConfigs.forEach((instanceConfig) => {
      const mergedConfig = allSharedConfigs?.find(
        (sharedConfig) => instanceConfig.connectorID === sharedConfig.ID,
      );
      const baseConfig = mergedConfig as IConnectorBaseConfig;

      if (mergedConfig) {
        mergedConfig.ID = instanceConfig.ID; //Make sure we return the ID of the instance, and not the base.
        mergedConfig.configured = instanceConfig.configured;
        mergedConfig.connected = instanceConfig.connected;
        mergedConfig.config = instanceConfig.config;
        // @ts-expect-error TS2322
        mergedConfig.advancedSettings = _.merge(
          baseConfig.advancedSettings,
          // @ts-expect-error TS18048
          instanceConfig.config.advancedSettings,
        );
        mergedConfig.exportSettings = _.merge(
          baseConfig.exportSettings,
          // @ts-expect-error TS18048
          instanceConfig.config.exportSettings,
        );
        mergedConfig.importSettings = _.merge(
          baseConfig.importSettings,
          // @ts-expect-error TS18048
          instanceConfig.config.importSettings,
        );
        mergedConfig.sourceTypes = instanceConfig.sourceTypes;

        if (instanceConfig.connected) {
          mergedConfig.areCredentialsValid = instanceConfig.areCredentialsValid;
        }
      }
    });

    return allSharedConfigs;
  }

  public static async getConnectionStates(filters: any, ctx: IContext) {
    const connectors = await getDBClient(ctx).read<IConnectorInstanceConfig>("ConnectorInstances", {
      filter: filters,
    });

    if (connectors) {
      const connectionStates = connectors.map((connector) => {
        return { orgID: connector.orgID, type: connector.type, connected: connector.connected };
      });
      return connectionStates;
    }
  }

  public static async hasActiveConnector(ctx: IContext): Promise<boolean> {
    try {
      ctx.logger.verbose("Checking if org is connected to an ERP system...");
      const activeConnector = await Connectors.getActiveConnector(ctx);
      if (activeConnector) {
        ctx.logger.verbose("Org is already connected to an ERP system.", { activeConnector });
        return true;
      }

      return false;
    } catch {
      ctx.logger.verbose("Org is not connected to an ERP system.");
      return false;
    }
  }
}
