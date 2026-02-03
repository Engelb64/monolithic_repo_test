import { execSync } from "child_process";
import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { config as awsConfig } from "aws-sdk";
import { ProxyAgent } from "proxy-agent";

import { ProjectName, type TProjectName, type TSharedResourcesOutputs } from "./types";

export * from "./types";

// Disable the "migrate to aws-sdk v3" warning
process.env.AWS_SDK_JS_SUPPRESS_MAINTENANCE_MODE_MESSAGE = "1";

/**
 * aws-sdk doesn't always auto-detect the proxy env vars, so we need to do this by hand.
 */
{
  // inside a nested block so this variable gets cleaned up after use.
  const proxyUrl =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy;
  if (proxyUrl) {
    awsConfig.update({
      httpOptions: {
        // There is some sort of confusion with typescript when run by Pulumi, where
        // it fails to compile this line without the "any" cast.
        agent: new ProxyAgent() as any,
      },
    });
  }
}

/**
 * This is list of manually-identified Amex proxy IPs. Add more here as we find them.
 *
 * You can find your current proxy IP by running the following command:
 *
 *   curl -s -w "\n" https://ifconfig.me
 *
 * Take this and look it up at https://whois.arin.net/rest/ip/$IP to see if it's part
 * of a larger CIDR block owned by Amex. If so, add the full block. If not, add the
 * single IP as a /32.
 */
export const AMEX_PROXY_IPS = [
  // AMEX-CENTRAL
  "148.173.0.0/16",
  // AMEX-FTL
  "139.71.0.0/16",
  // MENLO-SECURITY-V4-6
  "57.140.0.0/16",
] as const;

/**
 * Mostly needed as a type converter because aws.config.region is a string but most
 * new pulumi methods expect this enum type.
 */
export const awsRegion: aws.Region = aws.config.region!;
if (!awsRegion) {
  throw new Error("no aws region set in AWS config!");
}

// aws-sdk through pulumi doesn't always pick up AWS_DEFAULT_REGION, so be explicit here if we can.
process.env.AWS_REGION ??= awsRegion;

/**
 * Cache of StackReferences that have been created so we can reuse them
 * and not run into issues with duplicate resource names in pulumi config.
 */
const stackReferences: Record<string, pulumi.StackReference> = {};

/**
 * Attaches permissions and integrations to the Cloud Resource.
 *
 * @param {(AttachmentFunc<T>)[]} funcs - The functions to attach. See {@link https://example.com|Template URL} for more info
 * @returns {T} - The CloudResource instance.
 */
export type AttachFunc<T> = (...funcs: AttachmentFunc<T>[]) => T;

export type AttachmentFunc<T> = (cloudResource: T) => void;

export const AWS_API_VERSION = "2012-10-17";

/**
 * Type definition for environment names.
 * Can be either 'prod' for production or 'stage' for staging environment.
 */
export type EnvironmentName = "production" | "stage";

/**
 * Resolves the given environment name to a standardized string.
 *
 * This function takes an environment name as input and returns a standardized
 * string representation of the environment. It maps 'prod' to 'production' and
 * 'stage' to 'stage'.
 *
 * @param {string} environment - The environment name to resolve.
 * @returns {EnvironmentName} The standardized string representation of the environment.
 */
export const resolveEnvironmentName = (environment: string): EnvironmentName =>
  environment === "prod" || environment === "production" ? "production" : "stage";

/**
 * Returns the current git commit sha, which we use as the "app version" for datadog.
 */
export const commitSha = ({ short = false }: { short?: boolean } = {}) =>
  execSync(`git rev-parse ${short ? " --short" : ""} HEAD`)
    .toString()
    .trim();

/**
 * Returns the current git repository URL, to be provided to Datadog.
 */
export const repositoryURL = (environment: EnvironmentName) => {
  // Ensure that we use the always use the correct repository URL in prod, especially
  // if this is a deploy from a developer using `origin` to refer to their own fork.
  return environment === "production"
    ? "git@github.com:touchstone-id/core.git"
    : execSync("git config --get remote.origin.url").toString().trim();
};

type TStackRefOptions = { stackEnv?: "prod" | "prod-stage" };

/**
 * Retrieves a StackReference to the requested project in the current environment.
 * This works because we use the same "stack" name for each environment (e.g. `prod-stage`)
 *
 * @param {TProjectName} projectName - The name of the pulumi stack (service) to retrieve an output from.
 * @param {TStackRefOptions} options - Override
 * @returns {pulumi.StackReference} to the requested stack.
 */
export const getStackRef = (projectName: TProjectName, { stackEnv }: TStackRefOptions = {}) => {
  const stack = stackEnv || pulumi.getStack();
  if (stack != "prod" && stack != "prod-stage") {
    throw new Error(`Unrecognized pulumi stack environment: ${stack}`);
  }
  const stackName = `center/${projectName}/${stack}`;
  if (!stackReferences[stackName]) {
    stackReferences[stackName] = new pulumi.StackReference(stackName);
  }
  return stackReferences[stackName]!;
};

/**
 * Retrieve a Pulumi output from the requested project.
 *
 * @param {TProjectName} projectName - The name of the pulumi stack (service) to retrieve an output from.
 * @param {string} outputName - The property name of the output to retrieve.
 * @returns {pulumi.Output<T>} object that will eventually contain the requested output value.
 */
export const getOutput = <T = unknown>(
  projectName: TProjectName,
  outputName: string,
  stackRefOptions?: TStackRefOptions,
) => {
  return getStackRef(projectName, stackRefOptions).getOutput(outputName) as pulumi.Output<T>;
};

/**
 * Retrieve a required Pulumi output from the requested project.
 *
 * @param {TProjectName} projectName - The name of the pulumi stack (service) to retrieve an output from.
 * @param {string} outputName - The property name of the output to retrieve.
 * @returns {pulumi.Output<T>} object that will eventually contain the requested output value.
 */
export const requireOutput = <T = unknown>(
  projectName: TProjectName,
  outputName: string,
  stackRefOptions?: TStackRefOptions,
) => {
  return getStackRef(projectName, stackRefOptions).getOutput(outputName) as pulumi.Output<T>;
};

/**
 * Retrieve a "raw" Pulumi output value from the requested project.
 * Per getOutputValue(), may return undefined if the value is not available when requested.
 *
 * @param {TProjectName} projectName - The name of the pulumi stack (service) to retrieve an output from.
 * @param {string} outputName - The property name of the output to retrieve.
 * @returns {T} The requested output value.
 */
export const getOutputValue = async <T = unknown>(
  projectName: TProjectName,
  outputName: string,
  stackRefOptions?: TStackRefOptions,
) => {
  return (await getStackRef(projectName, stackRefOptions).getOutputValue(outputName)) as
    | T
    | undefined;
};

/**
 * Retrieve a "raw" required Pulumi output value from the requested project.
 * Per getOutputValue(), may return undefined if the value is not available when requested.
 *
 * @param {TProjectName} projectName - The name of the pulumi stack (service) to retrieve an output from.
 * @param {string} outputName - The property name of the output to retrieve.
 * @returns {T} The requested output value.
 */
export const requireOutputValue = async <T = unknown>(
  projectName: TProjectName,
  outputName: string,
  stackRefOptions?: TStackRefOptions,
) => {
  return (await getStackRef(projectName, stackRefOptions).requireOutputValue(outputName)) as T;
};

/**
 * Shortcut wrapper around getOutput to retrieve the shared stack's vpcId property.
 */
export const getVpcId = () => {
  return requireOutput<TSharedResourcesOutputs["network"]>(ProjectName.shared, "network").vpcId;
};
