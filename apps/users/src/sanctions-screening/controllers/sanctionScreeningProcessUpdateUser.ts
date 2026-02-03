import { SecretsManager } from "aws-sdk";

import { ApigeeClient, type ApigeeClientConfig } from "@core/apigee-hmac-client";
import type { IContext, IUser } from "@core/common";
import { SanctionStatus, type TSanctionStatus } from "@core/common/src/interfaces/User";

import { UserSanctionLock } from "../../../../utils/src/userSanctionLock";
import { UserUtilities } from "../../service/utils";
import type { SanctionScreeningMessage } from "../adapters/queue/base";
import type {
  SanctionCheckResponse,
  SanctionsConfig,
  SanctionValidationApplicantDetails,
  UserSanctionStatus,
} from "../adapters/types/base";
import type { SanctionScreeningProcessController } from "./base";

const OTP_EMAIL_REGEX = /^otp(\+[^@]*)?@getcenter\.com$/i;

export const sanctionScreeningProcessUpdateUserEventFunc =
  (controller: SanctionScreeningProcessController) =>
  async (
    sanctionScreeningMessage: SanctionScreeningMessage,
  ): Promise<UserSanctionStatus | null> => {
    const { userID, orgID } = sanctionScreeningMessage;
    try {
      controller.logger.info(
        `Checking user sanction screening status for user ${userID} with orgID ${orgID}`,
      );

      const sm = new SecretsManager({ region: process.env.REGION });
      const secretKey = `apigee-aexp-credentials.${process.env.ENV}`;
      const results = await sm.getSecretValue({ SecretId: secretKey }).promise();
      const {
        APIGEE_KEY,
        APIGEE_SECRET,
        APIGEE_SSL_PASSPHRASE,
        APIGEE_URL,
        APIGEE_SSL_CERT,
        APIGEE_SSL_KEY,
      } = JSON.parse(results.SecretString!) as {
        APIGEE_KEY: string;
        APIGEE_SECRET: string;
        APIGEE_SSL_CERT: string;
        APIGEE_SSL_KEY: string;
        APIGEE_SSL_PASSPHRASE: string;
        APIGEE_URL: string;
      };

      if (!controller.ctx) {
        controller.logger.error("Context not defined");
        throw new Error("Context not defined");
      }

      const isSanctionsScreeningPhase3Enabled =
        await controller.ctx.params?.featureFlags?.getFlagValue(
          {
            organization: { key: orgID },
          },
          "release-user-sanctions-bridger-integration",
        );

      if (!isSanctionsScreeningPhase3Enabled) {
        controller.logger.info("No 'release-user-sanctions-bridger-integration' feature flag");
        return null;
      }

      const { user: foundUser } = await UserUtilities.getUserProjection(controller.ctx, {
        orgID,
        userID,
      });

      if (!foundUser) {
        controller.logger.info(`User not found for userID: ${userID}`);
        throw new Error(`User not found for userID: ${userID}`);
      }

      const isOTPEmail = OTP_EMAIL_REGEX.test(foundUser.emailAddress);
      if (isOTPEmail) {
        controller.logger.info(`Skipping sanction screening for OTP email user: ${userID}`);
        return null;
      }

      const sanctionApplicantData = extractSanctionApplicantData(foundUser);

      controller.logger.info(
        `Extracted sanction applicant data for user ${userID}: ${JSON.stringify(sanctionApplicantData)}`,
      );

      const sanctionsParameters = {
        global: {
          cpliUnitSubGroupName: process.env.SANCTIONS_CPLI_UNIT_SUB_GROUP_NAME!,
          recordAssignType: process.env.SANCTIONS_RECORD_ASSIGN_TYPE!,
          roles: [process.env.SANCTIONS_ROLE!],
          cpliUnitName: process.env.SANCTIONS_CPLI_UNIT_NAME!,
          reportGenerationIndicator: process.env.SANCTIONS_REPORT_GENERATION_INDICATOR!,
          userIdentifier: process.env.SANCTIONS_USER_IDENTIFIER!,
          predefinedSearchName: process.env.SANCTIONS_PREDEFINED_SEARCH_NAME!,
          applicationName: process.env.SANCTIONS_APPLICATION_NAME!,
          clientIdentifier: process.env.SANCTIONS_CLIENT_IDENTIFIER!,
          groupIdentifier: process.env.SANCTIONS_GROUP_IDENTIFIER!,
        },
        apigeeConfig: {
          key: APIGEE_KEY,
          secret: APIGEE_SECRET,
          ssl: {
            cert: APIGEE_SSL_CERT,
            key: APIGEE_SSL_KEY,
            passphrase: APIGEE_SSL_PASSPHRASE,
            rejectUnauthorized: true,
          },
          baseURL: APIGEE_URL,
        },
      };

      const { sanctionStatus, sanctionCaseNumber } = await checkUserCompliance(
        controller.ctx,
        { userID, applicantDetails: sanctionApplicantData },
        sanctionsParameters,
      );

      await UserUtilities.addUserEvent(controller.ctx, {
        param: {
          ...foundUser,
          sanctionStatus,
          sanctionCaseNumber,
          changes: ["sanctionStatus", "sanctionCaseNumber"],
        },
        eventType: "update",
        skipEvent: false,
      });
      controller.logger.info(`User ${userID} sanction status updated to ${sanctionStatus}`);

      const user: UserSanctionStatus = {
        ID: userID,
        sanctionStatus,
      };

      return user;
    } catch (error: any) {
      controller.logger.error(
        `Error checking user sanction screening status for user ${userID}: ${error}`,
      );
      throw error;
    }
  };

export const sanctionScreeningProcessFailedFunc =
  (controller: SanctionScreeningProcessController) =>
  async (sanctionScreeningMessage: SanctionScreeningMessage): Promise<UserSanctionStatus> => {
    const { userID, orgID } = sanctionScreeningMessage;
    try {
      controller.logger.info(
        `Marking user ${userID} as not validated due to sanction screening failure`,
      );
      if (!controller.ctx) {
        controller.logger.error("Context not defined");
        throw new Error("Context not defined");
      }

      const { user: foundUser } = await UserUtilities.getUserProjection(controller.ctx, {
        orgID,
        userID,
      });

      if (!foundUser) {
        controller.logger.info(`User not found for userID: ${userID}`);
        throw new Error(`User not found for userID: ${userID}`);
      }

      await UserUtilities.addUserEvent(controller.ctx, {
        param: {
          ...foundUser,
          sanctionStatus: SanctionStatus.ValidationError,
          changes: ["sanctionStatus"],
        },
        eventType: "update",
        skipEvent: false,
      });

      controller.logger.info(
        `User ${userID} sanction status updated to ${SanctionStatus.ValidationError}`,
      );

      const user: UserSanctionStatus = {
        ID: userID,
        sanctionStatus: SanctionStatus.ValidationError,
      };

      return user;
    } catch (error: any) {
      controller.logger.error(
        `Error marking user ${userID} as not validated due to sanction screening failure: ${error}`,
      );
      throw error;
    }
  };

const extractSanctionApplicantData = (user: IUser): SanctionValidationApplicantDetails => {
  if (user.homeAddress) {
    //Casting to any because the homeAddres object type is not exact as IAddress interface
    user.homeAddress.address = (user.homeAddress as any).line1;
  }

  return {
    applicationSubmitter: true,
    customerType: "Individual",
    name: {
      firstName: user.firstName,
      middleName: "",
      lastName: user.lastName,
    },
    identities: [
      {
        identityType: "ACCOUNT_ID",
        identityValue: user.ID,
      },
    ],
    phones: [
      {
        number: user.phone || "",
        phoneType: "UNKNOWN",
      },
    ],
    ...(user.DOB
      ? { additionalInformation: [{ informationType: "DATE_OF_BIRTH", informationText: user.DOB }] }
      : {}),
    addresses: [
      {
        addressType: "CURRENT",
        address: {
          addressLine1:
            user.homeAddress?.address ||
            user.homeAddress?.address1 ||
            user.billingAddress?.address ||
            user.billingAddress?.address1 ||
            "",
          city: user.homeAddress?.city || user.billingAddress?.city || "",
          regionAreaCode: user.homeAddress?.state || user.billingAddress?.state || "",
          zipCode: user.homeAddress?.postalCode || user.billingAddress?.postalCode || "",
          countryCode: user.homeAddress?.country || user.billingAddress?.country || "",
        },
      },
    ],
  };
};

const checkUserCompliance = async (
  ctx: IContext,
  userInfo: {
    applicantDetails: SanctionValidationApplicantDetails;
    userID: string;
  },
  config: { apigeeConfig: ApigeeClientConfig; global: SanctionsConfig },
): Promise<{
  sanctionCaseNumber: string[];
  sanctionStatus: TSanctionStatus;
}> => {
  const apigeeClient = new ApigeeClient(config.apigeeConfig);
  const { applicantDetails, userID } = userInfo;
  const requestBody = {
    checkTypeFilter: ["GLOBAL_SANCTIONS"],
    globalSanctionsParameters: config.global,
    application: {
      applicantDetails: [applicantDetails],
    },
  };
  let validationResponse: SanctionCheckResponse;
  try {
    ctx.logger.info("Bridger requestBody:", { requestBody });
    const response = await apigeeClient.post<SanctionCheckResponse>(
      "/lending/noncard/v1/compliance/verification",
      requestBody,
    );
    validationResponse = response.data;
    ctx.logger.info(
      `Sanction screening response for user ${userID}: ${JSON.stringify(validationResponse)}`,
    );
  } catch (error: any) {
    ctx.logger.error(`Sanction screening failed for ${userID}`, {
      message: error?.message,
      name: error?.name,
      stack: error?.stack,
      status: error?.response?.status,
      responseData: error?.response?.data,
      responseHeaders: error?.response?.headers,
      requestUrl: error?.config?.url,
      method: error?.config?.method,
    });
    throw new Error(`Sanction screening failed for user ${userID} - Internal error`);
  }

  if (
    validationResponse.status !== "PASS" ||
    validationResponse.results?.length === 0 ||
    (validationResponse.results && validationResponse.results[0]?.details.length === 0)
  ) {
    ctx.logger.error("Call to bridger API wasn't successful", {
      body: applicantDetails,
    });
    throw new Error(`Sanction screening failed for user ${userID} - Internal error`);
  }
  const [userReport] = validationResponse.results!;

  const sanctionCaseNumber =
    userReport?.details
      ?.filter((detail) => detail.caseNumber !== "-1" || detail.matchCount !== "0")
      .map((detail) => detail.caseNumber) || [];

  const newSanctionUserStatus =
    sanctionCaseNumber?.length === 0 && userReport?.details?.length
      ? SanctionStatus.Screened
      : SanctionStatus.IncrementalInfoRequested;

  ctx.logger.info(
    `User ${userID} sanction status to update: ${newSanctionUserStatus} with cases: ${sanctionCaseNumber.join(", ")}`,
  );

  return { sanctionStatus: newSanctionUserStatus, sanctionCaseNumber };
};
