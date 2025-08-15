import type { IDependencies } from "@core/common";
import { LambdaApi } from "@core/service";

import packageJSON from "../../package.json";
import * as getData from "../lib/getData";
import { processRequest, respondToBot } from "../lib/slackBot";
import { getStatus } from "../monitoring/MonitoringService";

export class API extends LambdaApi {
  constructor(dependencies?: IDependencies) {
    super(packageJSON, dependencies);
    this.checkOrg = false;

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0/bylogin/{loginID}", getData.byLogin);
    this.on("GET", "/v3.0/byexpense/{expenseID}", getData.byExpense);
    this.on("GET", "/v3.0/status", getStatus);
    this.on("POST", "/v3.0/duck-bot", processRequest);
    this.on("POST", "/v3.0/processSlackRequest", respondToBot);
  }
}
