import type { Client } from "soap";

import type { IMasterCardSOAP } from "./IMasterCardSOAP";

export type IMasterCardSoapClient = {
  updateMasterCard(
    params: IMasterCardSOAP.IUpdateMasterCardInput,
  ): Promise<IMasterCardSOAP.IUpdateMasterCardOutput>;
} & Client;
