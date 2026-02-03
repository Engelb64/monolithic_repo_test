import { Utils as CIDUtils, type IContext, type IUser, type RoleCode } from "@core/common";
import { Mocks } from "@core/test-utils";

import { ImportJobSteps, JobStatus, ScheduledJobType } from "../validators";
import UsersData from "./Users.json";

export type IRawUserData = {
  ID: string;
  emailAddress: string;
  firstName: string;
  lastName: string;
  loginID: string;
  orgID: string;
  roles: RoleCode[];
  archived?: boolean;
};

export class MockRequest extends Mocks.ServiceRequest {
  send() {
    const segments = this.lambdaFunctionName.split("-");
    const [lambdaName] = segments;
    switch (lambdaName) {
      case "users": {
        if (this.httpMethod === "PUT" && this.resourcePath === "/v3.0/import") {
          return Promise.resolve({
            usersCount: 1,
            downloadURI: "",
            hasError: false,
            cardsData: { "ID-user-0-SP.email@UNITTESTORG.com": 100 },
          });
        }
        if (this.httpMethod === "PUT" && this.resourcePath === "/v3.0/import/delegates") {
          return Promise.resolve({ usersCount: 1, downloadURI: "", hasError: false });
        }
        if (this.httpMethod === "POST" && this.resourcePath === "/v3.0/batch") {
          return Promise.resolve(UsersData);
        }
        if (this.httpMethod === "GET" && this.resourcePath === "/v3.0") {
          return Promise.resolve({ items: UsersData });
        }
        break;
      }
      case "policies": {
        if (
          this.httpMethod === "PUT" &&
          this.resourcePath === "/v3.0/import/defaultapprover/{filename}" &&
          this.pathParams.filename
        ) {
          return Promise.resolve({ usersCount: 1, downloadURI: "", hasError: false });
        }
        break;
      }
      case "cards": {
        if (this.httpMethod === "POST" && this.resourcePath === "/v3.0/bulk") {
          return Promise.resolve({ result: [{ ID: "cardID" }], errors: [] });
        }
        break;
      }
      case "emails": {
        if (this.httpMethod === "POST" && this.resourcePath === "/v3.0/welcomeemaillist/private") {
          return Promise.resolve([]);
        }
        break;
      }
    }

    throw new Error(`unimplemented mock service handler ${this.lambdaFunctionName}`);
  }
}

export const createUser = ({
  orgID,
  roles,
  id,
  email,
  firstName,
  lastName,
  archived = false,
  delegateOf,
}: {
  email: string;
  firstName: string;
  id: string;
  lastName: string;
  orgID: string;
  roles: RoleCode[];
  archived?: boolean;
  delegateOf?: any;
}): IUser => {
  const newUserEvent: any = {
    key: orgID,
    entityType: "user",
    eventType: "create",
    orgID,
    loginID: email,
    ID: id,
    data: {
      archived,
      emailAddress: email,
      emailStatus: "uncheck",
      firstName,
      ID: id,
      lastName,
      loginID: email,
      orgID,
      roles,
      cards: [],
      toggles: [],
    },
  };

  if (delegateOf) {
    newUserEvent.data.delegateOf = delegateOf;
  }

  return newUserEvent.data;
};

export const createUserFromData = (data: IRawUserData) => {
  return createUser({
    orgID: data.orgID,
    roles: data.roles,
    id: data.ID,
    email: data.emailAddress,
    firstName: data.firstName,
    lastName: data.lastName,
    archived: data.archived,
  });
};

export const admin: IUser = createUserFromData(UsersData[4] as IRawUserData);

export const fm: IUser = createUserFromData(UsersData[5] as IRawUserData);

export const getMockedJob = (ctx: IContext, fileName: string) => {
  const id = CIDUtils.newID();
  const mockedJob = {
    key: id,
    childJobKey: id,
    entityID: id,
    status: JobStatus.active,
    isDeleted: false,
    requestID: "RequestID",
    requestedByUser: ctx.user.ID,
    expiryDate: 0,
    data: {
      deactivateExistingItems: false,
      orgID: ctx.user.orgID,
      fileName: "users.csv",
      operations: [
        {
          ID: CIDUtils.newID(),
          name: ImportJobSteps.importUsers,
          status: JobStatus.pending,
          response: {},
        },
        {
          ID: CIDUtils.newID(),
          name: ImportJobSteps.importDefaultApprover,
          status: JobStatus.pending,
          response: {},
        },
        {
          ID: CIDUtils.newID(),
          name: ImportJobSteps.orderCards,
          status: JobStatus.pending,
          response: {},
        },
      ],
    },
    orgID: ctx.user.orgID,
    subType: "importUsers",
    timeStamp: "2021-12-03T09:22:58.113Z",
    compositeKey: "active|importUsers|importUsers",
    type: ScheduledJobType.importUsers,
    lastEventTimeStamp: "2021-12-03T09:22:58.113Z",
  };

  return {
    ...mockedJob,
    data: {
      ...mockedJob.data,
      fileName,
    },
  };
};
