import type { IContext } from "../interfaces/Types";
import { getHttpClient } from "./HttpClient";

enum IUnlinkedFieldEnum {
  FIRST_NAME = "FIRST_NAME",
  LAST_NAME = "LAST_NAME",
  EMAIL_ADDRESS = "EMAIL_ADDRESS",
  BILLING_ADDRESS = "BILLING_ADDRESS",
  DEFAULT_APPROVER = "DEFAULT_APPROVER",
  DEFAULT_COST_CENTER = "DEFAULT_COST_CENTER",
}

enum IProcessingStatusEnum {
  READY_TO_ONBOARD = "READY_TO_ONBOARD",
  ONBOARDING = "ONBOARDING",
  ONBOARDING_WORKER_COMPLETED = "ONBOARDING_WORKER_COMPLETED",
  FAILED_TO_ONBOARD = "FAILED_TO_ONBOARD",
  ACTIVE = "ACTIVE",
  READY_TO_DEACTIVATE = "READY_TO_DEACTIVATE",
  DEACTIVATING = "DEACTIVATING",
  FAILED_TO_DEACTIVATE = "FAILED_TO_DEACTIVATE",
  INACTIVE = "INACTIVE",
}

type ILocation = {
  id: string;
  city?: string;
  country?: string;
  name?: string;
  phoneNumber?: string;
  state?: string;
  street1?: string;
  street2?: string;
  zipCode?: string;
};

type IGroup = {
  id: string;
  name?: string;
  parentGroup?: string;
  type?: string;
};

type IEmployee = {
  groups: IGroup[];
  id: string;
  orgId: string;
  type: string;
  unlinkedFields: IUnlinkedFieldEnum[];
  company?: string;
  createdAt?: Date;
  dateOfBirth?: Date;
  displayFullName?: string;
  employeeNumber?: string;
  employmentStatus?: string;
  firstName?: string;
  gender?: string;
  hireDate?: Date;
  homeLocation?: ILocation;
  lastName?: string;
  managerId?: string;
  mobilePhoneNumber?: string;
  modifiedAt?: Date;
  personalEmail?: string;
  preferredName?: string;
  processingStatus?: IProcessingStatusEnum;
  remoteCreatedAt?: Date;
  remoteId?: string;
  remoteWasDeleted?: boolean;
  startDate?: Date;
  terminationDate?: Date;
  userId?: string;
  username?: string;
  workEmail?: string;
  workLocation?: ILocation;
};

// Old name for HRIS is HR Connect
export class HRISUtils {
  ctx: IContext;
  url: string;

  constructor(ctx: IContext) {
    if (!ctx) {
      throw new Error("Missing parameter 'ctx'.");
    }
    if (!process.env.DEVELOPER_API) {
      throw new Error("DEVELOPER_API not defined");
    }
    this.ctx = ctx;
    this.url = `${process.env.DEVELOPER_API}/hris`;
  }

  async checkFeatureFlag(orgID: string) {
    const featureFlags = this.ctx.params?.featureFlags;
    if (!featureFlags) {
      throw new Error("Feature flags not available");
    }

    const hrConnectEnabled = featureFlags.getFlagValue(
      {
        organization: { key: orgID },
      },
      "release-hr-connect",
    );

    this.ctx.logger.verbose("HR Connect enabled", { hrConnectEnabled });

    return hrConnectEnabled;
  }

  public async getEmployee(userID: string) {
    try {
      const res = await getHttpClient(this.ctx).get(`${this.url}/employees?userId=${userID}`, {
        headers: {
          Authorization: `Bearer ${this.ctx.accessToken}`,
        },
      });

      return res?.data as IEmployee;
    } catch (err) {
      this.ctx.logger.error("Failed to get HR Connect employee", { error: err });
      return null;
    }
  }

  public async unlinkFields({
    userID,
    unlinkedFields,
  }: {
    unlinkedFields: string[];
    userID: string;
  }) {
    const employee = await this.getEmployee(userID);

    if (!employee) {
      return Promise.resolve();
    }

    try {
      let data = {};
      data = employee.unlinkedFields
        ? {
            unlinkedFields: [...employee.unlinkedFields, ...unlinkedFields],
          }
        : {
            unlinkedFields,
          };

      await this.ctx.params!.httpClient!.put(
        `${process.env.DEVELOPER_API}/hris/employees/${employee.id}/unlinked-fields`,
        data,
        {
          headers: {
            Authorization: `Bearer ${this.ctx.accessToken}`,
          },
        },
      );
    } catch (err) {
      this.ctx.logger.error("Failed to update HR Connect", { error: err });
      throw err;
    }
  }
}

export class HRISUtilsPure {
  url: string;

  constructor() {
    if (!process.env.DEVELOPER_API) {
      throw new Error("DEVELOPER_API not defined");
    }
    this.url = `${process.env.DEVELOPER_API}/hris`;
  }

  public async getEmployee(userID: string, accessToken: string) {
    try {
      const res = await getHttpClient().get(`${this.url}/employees?userId=${userID}`, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      return res?.data as IEmployee;
    } catch {
      return null;
    }
  }
}
