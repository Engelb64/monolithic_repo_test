import type { IClientVersions } from "@core/common";

import type { ChatbotConfigSecret } from "../ChatbotHelper";

export default class MockSecretsManager {
  deleteSecret() {
    return {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      promise: () => {},
    };
  }

  getSecretValue(params: { SecretId: string }) {
    return {
      promise: function () {
        if (params?.SecretId === "cid-dev-google-maps-locations") {
          const data: IClientVersions = {
            ios: "testGoogleMapsApiKeyIOS",
            android: "testGoogleMapsApiKeyAndroid",
            web: "testGoogleMapsApiKeyWeb",
          };
          return {
            SecretString: JSON.stringify(data),
          };
        } else if (params?.SecretId === "cid-dev-chatbot-config") {
          const data: ChatbotConfigSecret = {
            orgID: "000111222333",
            developerName_web: "Center_Unit_Test_Web_Messaging",
            developerName_mobile: "Center_Unit_Test_Mobile_Messaging",
            siteURL: "https://getcenter.my.site.domain/0123",
            scrtURL: "https://getcenter.my.scrt.domain",
          };
          return {
            SecretString: JSON.stringify(data),
          };
        } else {
          throw new Error("Secrets Manager Mock can't find the specified secret.");
        }
      },
    };
  }

  describeSecret() {
    return {
      promise: () => ({}),
    };
  }

  updateSecret() {
    return {
      // eslint-disable-next-line @typescript-eslint/no-empty-function
      promise: () => {},
    };
  }
}
