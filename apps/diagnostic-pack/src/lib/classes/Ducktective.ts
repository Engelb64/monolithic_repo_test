import type { ILogger } from "@core/logger";

import {
  Card,
  Events,
  Expense,
  LogsExtractor,
  Org,
  Policy,
  User,
  type ICardRequest,
  type IEventsRequest,
  type IExpenseRequest,
  type ILogsExtractor,
  type IOrgRequest,
  type IPolicyRequest,
  type IPolicyType,
  type IUserRequest,
} from ".";

export type IDucktectiveResponse = {
  cards?: any[];
  events?: any[];
  expenses?: any[];
  fields?: any[];
  forms?: any[];
  logs?: any;
  org?: any;
  policy?: any;
  rules?: any[];
  user?: any;
};

export type IParams = {
  endTime?: number;
  expandList?: string[];
  policyTypes?: IPolicyType[];
  servicesList?: string[];
  startTime?: number;
  statusCode?: number;
  withLogs?: boolean;
};

type GetErrorsByUserInput = {
  data: Record<string, unknown>;
  login: string;
  services: string[];
  end?: number;
  start?: number;
  status?: number;
};

export class Ducktective {
  readonly logger: ILogger;
  readonly cardReq: ICardRequest;
  readonly expReq: IExpenseRequest;
  readonly polReq: IPolicyRequest;
  readonly orgReq: IOrgRequest;
  readonly userReq: IUserRequest;
  readonly eventsReq: IEventsRequest;
  readonly logsReq: ILogsExtractor;

  constructor(logger: ILogger) {
    this.logger = logger || console;
    this.cardReq = new Card(this.logger);
    this.expReq = new Expense(this.logger);
    this.polReq = new Policy(this.logger);
    this.orgReq = new Org(this.logger);
    this.userReq = new User(this.logger);
    this.eventsReq = new Events(this.logger);
    this.logsReq = new LogsExtractor(this.logger);
  }

  async getDataByExpenseID(expenseID: string, params: IParams): Promise<IDucktectiveResponse> {
    const { withLogs, startTime, endTime, servicesList, statusCode, expandList } = params;
    const services = servicesList || ["expenses"];
    const expense = await this.expReq.getByID(expenseID);

    if (!expense?.userID || !expense.orgID) {
      const notFound: any = new Error(`Expense "${expenseID}" not found`);
      notFound.status = 404;
      throw notFound;
    }

    const { orgID, userID, policyID } = expense;

    const promises: Promise<Record<string, unknown>>[] = [];
    const data: Record<string, unknown> = {};
    data.expenses = [expense];

    if (expandList?.length) {
      expandList.forEach((item) => {
        if (item === "user") {
          promises.push(this.userReq.getByID(userID, data));
        }
        if (item === "org") {
          promises.push(this.orgReq.getByID(orgID, data));
        }
        if (item === "cards") {
          promises.push(this.cardReq.getByUserID(userID, orgID, data));
        }
        if (item === "events") {
          promises.push(
            this.eventsReq.getByUserID({
              userID,
              orgID,
              data,
              since: startTime,
            }),
          );
        }
        if (item === "policy") {
          promises.push(this.expReq.getPolicy(policyID, orgID, data));
        }
        if (item === "rules") {
          promises.push(this.polReq.getForOrg(orgID, "rules", data));
        }
        if (item === "fields") {
          promises.push(this.polReq.getForOrg(orgID, "fields", data));
        }
        if (item === "forms") {
          promises.push(this.polReq.getForOrg(orgID, "forms", data));
        }
      });
    }

    await Promise.all(promises);

    const loginID = data.user?.["loginID"];
    if (withLogs && loginID) {
      await this.getErrorsByUser({
        login: loginID,
        services,
        status: statusCode,
        data,
        start: startTime,
        end: endTime,
      });
    }

    return data;
  }

  async getDataByUserLogin(login: string, params: IParams): Promise<IDucktectiveResponse> {
    const { withLogs, startTime, endTime, servicesList, statusCode, expandList } = params;
    const services = servicesList || ["users", "expenses", "organizations"];
    const user = await this.userReq.getByLogin(login);

    if (!user?.ID || !user.orgID) {
      const notFound: any = new Error(`User "${login}" not found`);
      notFound.status = 404;
      throw notFound;
    }

    const promises: Promise<Record<string, unknown>>[] = [];
    const data: Record<string, unknown> = {};

    if (expandList?.length) {
      expandList.forEach((item) => {
        if (item === "expenses") {
          promises.push(this.expReq.getByUserID(user.ID, user.orgID, data));
        }
        if (item === "org") {
          promises.push(this.orgReq.getByID(user.orgID, data));
        }
        if (item === "cards") {
          promises.push(this.cardReq.getByUserID(user.ID, user.orgID, data));
        }
        if (item === "events") {
          promises.push(
            this.eventsReq.getByUserID({
              userID: user.ID,
              orgID: user.orgID,
              data,
              since: startTime,
            }),
          );
        }
        if (item === "rules") {
          promises.push(this.polReq.getForOrg(user.orgID, "rules", data));
        }
        if (item === "fields") {
          promises.push(this.polReq.getForOrg(user.orgID, "fields", data));
        }
        if (item === "forms") {
          promises.push(this.polReq.getForOrg(user.orgID, "forms", data));
        }
      });
    }

    if (withLogs) {
      promises.push(
        this.getErrorsByUser({
          login: user.loginID,
          services,
          status: statusCode,
          data,
          start: startTime,
          end: endTime,
        }),
      );
    }

    await Promise.all(promises);

    return { user, ...data };
  }

  async getErrorsByUser({
    login,
    services,
    status = 500,
    data,
    start,
    end,
  }: GetErrorsByUserInput): Promise<Record<string, unknown>> {
    this.logsReq.setQuery(
      `parse "METRIC: API * * * (" as method, url, statusCode
				| fields @timestamp, service, userid as loginID, requestid, concat(tolower(service), url) as path, concat(statusCode, " ", method, " ", path) as endpoint
				| filter statusCode>=${status} AND loginID = '${login}'`,
    );

    data.logs = await this.logsReq.getLogs({
      services,
      startTime: start,
      endTime: end,
    });

    return data;
  }
}
