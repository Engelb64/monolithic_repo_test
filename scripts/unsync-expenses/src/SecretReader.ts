import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { fromSSO } from "@aws-sdk/credential-providers";
import { NodeHttpHandler, type NodeHttpHandlerOptions } from "@aws-sdk/node-http-handler";
import { ProxyAgent } from "proxy-agent";

export class SecretReader<T> {
  protected region: string;

  public constructor(region: string) {
    this.region = region;
  }

  public getRequestHandler(): NodeHttpHandler {
    const proxyConfig: NodeHttpHandlerOptions = {};
    if (process.env.HTTPS_PROXY || process.env.https_proxy) {
      proxyConfig.httpsAgent = new ProxyAgent({ rejectUnauthorized: false });
    }

    if (process.env.HTTP_PROXY || process.env.http_proxy) {
      proxyConfig.httpAgent = new ProxyAgent({ rejectUnauthorized: false });
    }

    return new NodeHttpHandler(proxyConfig);
  }

  public async getSecret(secretName: string, profileName?: string): Promise<T> {
    const requestHandler = this.getRequestHandler() as any;
    const clientConfig = { requestHandler };
    const profile = profileName ?? process.env.AWS_PROFILE ?? "core";
    const client = new SecretsManagerClient({
      region: this.region,
      requestHandler,
      credentials: fromSSO({ profile, clientConfig }),
    });

    const response = await client.send(
      new GetSecretValueCommand({
        SecretId: secretName,
        VersionStage: "AWSCURRENT", // VersionStage defaults to AWSCURRENT if unspecified
      }),
    );

    const secret = response.SecretString;
    if (secret) {
      const value = JSON.parse(secret) as T;
      return value;
    } else {
      throw new Error("Secret value is not a string");
    }
  }
}
