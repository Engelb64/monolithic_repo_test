export default class MockSecretsManager {
  deleteSecret() {
    return {
      promise: () => {},
    };
  }

  getSecretValue() {
    const future = new Date();
    future.setFullYear(new Date().getFullYear() + 1);
    const timestamp = future.getTime() / 1000;
    const tokenData = {
      access_token: "abcdefghijklmn",
      expires_on: timestamp,
      token_type: "Bearer",
    };
    return {
      promise: async function () {
        return { SecretString: JSON.stringify(tokenData) };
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
      promise: () => {},
    };
  }
}
