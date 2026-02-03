import type { IServiceRequest } from "./ServiceRequest";

//This interface describes the standard Lambda context object that is passed to our lambda functions
//from the Lambda runtime.
export type ILambdaContext = {
  //arn:aws:Lambda:us-west-2:185531107109:function:authorizer-v2-0
  invokedFunctionArn: string;
  awsRequestId?: string;
  callbackWaitsForEmptyEventLoop?: boolean;
  functionName?: string;
  functionVersion?: string;
  getRemainingTimeInMillis?: () => number;
  invokeid?: string;
  logGroupName?: string;
  logStreamName?: string;
  memoryLimitInMB?: string;
};

export type ILambdaServiceRequest = {
  headers: Record<string, string | undefined>;
  lambdaFunctionName: string;
  pathParams: Record<string, string>;
  queryParams: Record<string, string | string[] | boolean | number | null | undefined>;
  resourcePath: string;
  send(done?: (err?: Error, result?: any) => void): Promise<any>;
  // force recipient to enforce CR and use orgid parameter
  checkOrg?: boolean;
  lambdaEvent?: () => object;
  maxRetries?: number;
  timeout?: number;
} & IServiceRequest;
