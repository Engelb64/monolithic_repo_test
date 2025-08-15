/* eslint-disable @typescript-eslint/unbound-method */
/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2017 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import * as _ from "lodash";

import { Countries, type ICountry } from "@core/center-sdk";
import { ApiResponse, type Api, type IApiResponse, type IContext } from "@core/common";
import { LambdaApi, Validators } from "@core/service";

import packageJSON from "../package.json";
import { Bookings } from "./bookings";
import { Cards } from "./cards";
import { Emails } from "./emails";
import { MissingExpenseChecker } from "./ExpenseConsistencyCheckScript/MissingExpenseChecker";
import { Expenses } from "./expenses";
import { Forms } from "./forms";
import { Policies } from "./policies";
import { CreditProxy } from "./proxy";
import { Synthesize } from "./synthesize";
import { TargetingGroups } from "./targetingGroups";
import { Toggles } from "./toggles";
import { Transactions } from "./transactions";
import { Users } from "./users";
import { UserSanctionLock } from "./userSanctionLock";

export class API extends LambdaApi {
  constructor(dependencies: any) {
    super(packageJSON, dependencies);
    this.checkOrg = false;

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("POST", "/v3.0/log/{level}", this.logMessage);
    this.on("POST", "/v3.0/validation/expenses/{orgID}", MissingExpenseChecker.checkExpenses);
    this.on("GET", "/v3.0/expenses/allowedcards", Expenses.getAllowedSyntheticExpenseCards);
    this.on("POST", "/v3.0/expenses/settle/{expenseID}", Expenses.settleTransaction);
    this.on("POST", "/v3.0/expenses/reverse/{expenseID}", Expenses.reverseTransaction);
    this.on("GET", "/v3.0/toggles/evaluate/{orgID}/{userID}", Toggles.evaluateTogglesForUser);
    this.on("GET", "/v3.0/toggles/evaluate/{orgID}", Toggles.evaluateTogglesForOrg);
    this.on("GET", "/v3.0/toggles/evaluate", Toggles.evaluateTogglesForAll);
    this.on("PATCH", "/v3.0/toggles/{toggleID}/{orgID}/{userID}", Toggles.enableToggle);
    this.on("PATCH", "/v3.0/toggles/{toggleID}/{orgID}", Toggles.enableToggle);
    this.on("PATCH", "/v3.0/toggles/{toggleID}", Toggles.enableToggle);
    this.on("PATCH", "/v3.0/toggles/safeglobalswitch/{toggleID}", Toggles.safeSwitchGlobalToggle);
    this.on("GET", "/v3.0/toggles", Toggles.getAllAvailableToggles);
    this.on("PUT", "/v3.0/toggles", Toggles.bulkToggle);
    this.on("GET", "/v3.0/toggles/{toggleID}/status/{status}", Toggles.getOrgsByToggle);
    this.on("DELETE", "/v3.0/toggles/{toggleID}/{orgID}/{userID}", Toggles.deleteToggleForUser);
    this.on("DELETE", "/v3.0/toggles/{toggleID}/{orgID}", Toggles.deleteToggleForOrg);
    this.on("DELETE", "/v3.0/toggles/{toggleID}", Toggles.deleteToggleGlobally);
    this.on("PATCH", "/v3.0/toggles/{toggleID}/clientversions", Toggles.updateToggleClientVersions);
    this.on(
      "DELETE",
      "/v3.0/toggles/{toggleID}/clientversions/{clientID}",
      Toggles.deleteToggleClientVersions,
    );

    this.on("GET", "/v3.0/targeting-groups/{key}", TargetingGroups.evaluate);
    this.on(
      "PATCH",
      "/v3.0/targeting-groups/included-orgs/{key}/{orgID}",
      TargetingGroups.updateEnabledOrgs,
    );
    this.on("PATCH", "/v3.0/toggle-smart-receipts", TargetingGroups.toggleSmartReceipts);

    // Synthesize data/transactions
    this.on("POST", "/v3.0/expenses", Synthesize.expenseTransaction); // TODO: delete this old URL once web automation tests are updated
    this.on("POST", "/v3.0/expenses/acxlevel2data/{expenseID}", Synthesize.triggerAcxLevel2Data); // TODO: delete this old URL once web automation tests are updated
    this.on("POST", "/v3.0/synthetic/expense", Synthesize.expenseTransaction);
    this.on("POST", "/v3.0/synthetic/webhook", Synthesize.webhookTransaction);
    this.on("POST", "/v3.0/synthetic/card/{cardToken}/status", Synthesize.webhookCardStatus);
    this.on("POST", "/v3.0/synthetic/card/{cardToken}/provision", Synthesize.webhookCardProvision);
    this.on("POST", "/v3.0/synthetic/acxlevel2data/{expenseID}", Synthesize.triggerAcxLevel2Data);
    this.on("POST", "/v3.0/synthetic/spotnana/trip", Synthesize.spotnanaTrip);
    this.on("POST", "/v3.0/synthetic/booking-matching", Synthesize.generateMatchingBooking);

    this.on("POST", "/v3.0/bookings/project", Bookings.project);

    // credit proxy
    this.on("POST", "/v3.0/creditproxy/echo", CreditProxy.sendEcho);
    this.on("POST", "/v3.0/creditproxy/startpoller", CreditProxy.startPoller);
    this.on("POST", "/v3.0/creditproxy/stoppoller", CreditProxy.stopPoller);

    // cards
    this.on("GET", "/v3.0/cards/{cardToken}", Cards.getCardDetails);
    this.on("PUT", "/v3.0/cards/{cardToken}", Cards.setCardDetails);
    this.on("PUT", "/v3.0/cards/{cardToken}/repair", Cards.repairCard);
    this.on("POST", "/v3.0/cards/{cardToken}/expiry", Cards.updateExpiry);

    // transactions
    this.on("POST", "/v3.0/transactions/restore", Transactions.restore);

    // emails
    this.on("GET", "/v3.0/emails/suppressed", Emails.listSuppressed);
    this.on("GET", "/v3.0/emails/suppressed/{email}", Emails.getSuppressed);
    this.on("POST", "/v3.0/emails/suppressed/{email}", Emails.addSuppressed);
    this.on("DELETE", "/v3.0/emails/suppressed/{email}", Emails.removeSuppressed);

    // users
    this.on("POST", "/v3.0/users/set-password", Users.setPassword);
    this.on("POST", "/v3.0/users/sanction/status", UserSanctionLock.applyStatus);

    //codes
    this.on("GET", "/v3.0/countries", this.getCountries);
    this.on("POST", "/v3.0/policyrun/{orgID}", Policies.run);

    // forms
    this.on("POST", "/v3.0/forms/standard-fields", Forms.getAndSyncStandardFields);
    this.on("POST", "/v3.0/forms/migrate-refresh-list-fields", Forms.migrateRefreshListFields);
  }

  getCountries() {
    const countries: ICountry[] = Countries.getAll();
    if (!countries) {
      return ApiResponse.notFound();
    }
    return ApiResponse.ok(countries);
  }

  async logMessage(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const body = request.requestBody;
    const validator = new LogRequestValidator();
    await validator.validate(body);
    const level = (request.pathParams?.level ?? "info").toLowerCase();
    // https://centerid.atlassian.net/browse/CV3-14568 backward compat - support both forms
    const detail = body.detail ?? body.details;
    switch (level) {
      case "error":
        if (detail) {
          ctx.logger.error(body.message, { detail });
        } else {
          ctx.logger.error(body.message);
        }
        break;
      case "warn":
        if (detail) {
          ctx.logger.warn(body.message, { detail });
        } else {
          ctx.logger.warn(body.message);
        }
        break;
      default:
        if (detail) {
          ctx.logger.verbose(body.message, { detail });
        } else {
          ctx.logger.verbose(body.message);
        }
    }

    // always return success - the logging side effect is the point
    return ApiResponse.noContent();
  }
}

export class LogRequestValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        message: { type: "string", required: true },
        detail: { type: "object", required: false },
      },
      required: ["message"],
    });
  }
}
