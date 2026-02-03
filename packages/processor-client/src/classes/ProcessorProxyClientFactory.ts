import { isSyntheticCardProgram, type IComdataCustomerID } from "@core/cards-sdk";
import type { IContext } from "@core/common";

import type { ICorpayCardsApiRestClient } from "../interfaces/ICorpayCardsApiRestClient";
import type { IProcessorProxyClient } from "../interfaces/IProcessorProxyClient";
import { ComdataProxyClient } from "./ComdataProxyClient";
import { CorpayCardsApiRestClient } from "./CorpayCardsAPIRestClient";
import { FakeComdataProxyClient } from "./FakeComdataProxyClient";
import { FakeCorpayCardsApiRestClient } from "./FakeCorpayCardsAPIRestClient";

export class ProcessorProxyClientFactory {
  static getInstance = (
    options?: IComdataCustomerID,
    { useNewLockingMechanism = false }: { useNewLockingMechanism?: boolean } = {},
  ): IProcessorProxyClient => {
    if (options) {
      if (isSyntheticCardProgram(options)) {
        return new FakeComdataProxyClient(options, { useNewLockingMechanism });
      }

      return new ComdataProxyClient(options, { useNewLockingMechanism });
    }

    throw new Error("NotImplementedException");
  };

  static getRESTClient = (
    options: IComdataCustomerID & {
      ctx: IContext;
    },
  ): ICorpayCardsApiRestClient => {
    if (options) {
      // Sandbox organizations in stage and production environments
      // use fake card program, with accountNo and customerID prefixed with "TEST-"
      // to denote that card program and cards do not exist with CorPay
      // and any calls to CorPay APIs should be avoided.
      if (isSyntheticCardProgram(options)) {
        return new FakeCorpayCardsApiRestClient(options);
      }

      return new CorpayCardsApiRestClient(options);
    }

    throw new Error("NotImplementedException");
  };
}
