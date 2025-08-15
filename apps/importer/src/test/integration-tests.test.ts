import fs from "fs";
import axios, { type AxiosResponse } from "axios";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  ContentType,
  CORS_PROXY,
  RoleCode,
  S3UtilsV2,
  Services,
  Utils,
  type IUser,
  type IUserExternal,
} from "@core/common";
import * as Test from "@core/test-utils";
import { Expect, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

import { JobStatus } from "../validators";

const ctx = Mocks.getMockContext({
  service: "importer-tests",
  params: {
    LambdaServiceRequest: Services.LambdaServiceRequest,
    s3UtilsV2: new S3UtilsV2(),
    IsIntegrationTest: true,
  },
  overrideEnv: "stage",
  useLogger: true,
});

const environment = ctx.env;

const fileName = "integrationTest.csv";

let crToken: string;
let fmUser: IUserExternal;
let fmToken: string;
let userID: string;

const userData: IUser = {
  emailAddress: "integration-test@getcenter.domain",
  cards: [],
  firstName: "Integration",
  lastName: "Test",
  ID: "testID",
  loginID: "integration-test@getcenter.domain",
  orgID: "e59a5cfd-3ac4-4737-8a0f-90554b4fced9",
  roles: [RoleCode.FM, RoleCode.SP, RoleCode.expenseDelegate],
  hasToggle(): boolean {
    return true;
  },
  // @ts-expect-error TS2322
  highestRole: null,
  hasRole(): boolean {
    return true;
  },
  employeeID: "1",
  archived: false,
  defaultCostCenter: { name: "Strelka root", ID: "testID" },
  defaultApprover: {
    name: "Finance Manager",
  },
};

class Users {
  static async getUploadUrl(
    token: string,
    expectedStatusCode: number,
  ): Promise<{ URI: string; fileID: string }> {
    const request = {
      method: "GET",
      url: `/users/v3.0/uploaduri?contenttype=${ContentType.csv}&filename=integrationTest.csv`,
    };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    if (response?.status === 200) {
      expect(response?.data.URI).to.exist;
      expect(response?.data.fileID).to.exist;
    }
    return response?.data;
  }

  static async uploadFile(url: string, file: Buffer, expectedStatusCode: number): Promise<void> {
    const client = axios.create();
    const response = await client.put(`${CORS_PROXY}/${url}`, file, {
      headers: {
        "Content-Type": ContentType.csv,
        origin: CORS_PROXY,
      },
    });
    expect(response?.status).to.equal(expectedStatusCode);
  }

  static async getUserByEmail(
    email: string,
    token: string,
    expectedStatusCode: number,
  ): Promise<IUser> {
    const request = { method: "GET", url: `/users/v3.0?loginid=${email}` };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response?.data;
  }

  static async getUserByID(ID: string, token: string, expectedStatusCode: number): Promise<IUser> {
    const request = { method: "GET", url: `/users/v3.0/${ID}` };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status).to.equal(expectedStatusCode);
    return response?.data;
  }

  static async deleteUser(ID: string, token: string, expectedStatusCode: number): Promise<void> {
    const request = { method: "DELETE", url: `/users/v3.0/${ID}?orgID=${fmUser.orgID}` };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status, `deleteUser ${ID} in org ${fmUser.orgID}`).to.equal(
      expectedStatusCode,
    );
  }
}

class Jobs {
  static async importUsers(
    token: string,
    file: string,
    expectedStatusCode: number,
  ): Promise<{ ID }> {
    const request = {
      method: "POST",
      url: `/jobs/v3.0/users/import?orgid=${fmUser.orgID}`,
      data: {
        fileName: file,
        type: "importUsers",
      },
    };
    const response = await Test.callAPI(environment, token, request);
    expect(response?.status, `Import users to org ${fmUser.orgID}`).to.equal(expectedStatusCode);
    Expect.exists(response?.data?.ID);
    return response?.data;
  }

  static async checkStatus(token: string, jobID: string) {
    const request = {
      method: "GET",
      url: `/jobs/v3.0/${jobID}`,
    };

    return await Test.callAPI(environment, token, request);
  }
}

describe(
  "Importer integration tests",
  {
    timeout: 300_000,
    sequential: true,
    // retry extra due to cold start and potential interaction with other test runners
    retry: 3,
  },
  () => {
    beforeAll(async () => {
      expect(environment).to.equal("stage");
      try {
        //FM User Auth
        fmToken = await getAuthToken(ctx, TestCredentials.importer.FM);
        fmUser = await Test.Users.getMe(ctx.env, "v3.0", fmToken);

        //CR User Auth
        crToken = await getAuthToken(ctx, TestCredentials.CR.CR);
      } catch (error) {
        console.error(error);
      }
    }, 300_000);

    afterAll(async () => {
      //Delete user
      let user: IUser | undefined;
      Expect.exists(userID, "userID variable should exist in afterAll");
      try {
        await Users.deleteUser(userID, fmToken, 204);
        user = await Users.getUserByID(userID, fmToken, 200);
      } catch (error) {
        console.error(error);
      }

      expect(user).to.exist;
      expect(user?.archived).to.equal(true);
    }, 300000);

    it("Run importer", async () => {
      //Upload file
      const { URI, fileID } = await Users.getUploadUrl(fmToken, 200);
      const file = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      await Users.uploadFile(URI, file, 200);

      //Run job importer
      const { ID: jobID } = await Jobs.importUsers(crToken, fileID, 200);

      let response: AxiosResponse | undefined;
      do {
        response = await Jobs.checkStatus(fmToken, jobID);

        await Utils.wait(5000);
      } while (
        response?.data?.status === JobStatus.pending ||
        response?.data?.status === JobStatus.active
      );

      expect(response?.status).to.equal(200);
      expect(response?.data?.status).to.exist;
      expect(response?.data?.status).to.be.oneOf([
        JobStatus.complete,
        JobStatus.completeWithWarning,
      ]);
      expect(response?.data?.operations).to.exist;
      expect(response?.data?.operations).to.not.have.length(0);
      for (const operation of response?.data?.operations ?? []) {
        expect(operation).to.not.equal(JobStatus.failed);
      }

      //Check user
      const user = await Users.getUserByEmail(userData.emailAddress, fmToken, 200);
      expect(user).to.exist;
      expect(user?.ID).to.exist;
      userID = user.ID;
      expect(user?.employeeID).to.equal(userData.employeeID);
      expect(user?.orgID).to.equal(userData.orgID);
      // TODO: figure out why import does not restore user, fix and uncomment
      // expect(user?.archived).to.equal(userData.archived);
      expect(user?.defaultCostCenter?.name).to.equal(userData.defaultCostCenter?.name);
      expect(user?.billingAddress).to.exist;
      expect(user?.roles).to.have.length(userData.roles.length);
    });
  },
);
