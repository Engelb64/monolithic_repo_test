import type { IDependencies } from "@core/common";
import { LambdaApi } from "@core/service";

import packageJSON from "../../package.json";
import { apiBaseURI } from "../consts";
import { deleteGeneralLedgerAccount } from "./delete";
import { getGeneralLedger } from "./get";
import { bulkCreateGeneralLedgerAccount, postGeneralLedgerAccount } from "./post";
import { putGeneralLedgerAccount } from "./put";

export class API extends LambdaApi {
  constructor(dependencies?: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", apiBaseURI, getGeneralLedger);
    this.on("GET", `${apiBaseURI}/private`, getGeneralLedger); // no auth required
    this.on("GET", `${apiBaseURI}/{glAccountID}`, getGeneralLedger);
    this.on("POST", apiBaseURI, postGeneralLedgerAccount);
    this.on("POST", `${apiBaseURI}/bulkcreate`, bulkCreateGeneralLedgerAccount);
    this.on("PUT", `${apiBaseURI}/{glAccountID}`, putGeneralLedgerAccount);
    this.on("DELETE", `${apiBaseURI}/{glAccountID}`, deleteGeneralLedgerAccount);
  }
}
