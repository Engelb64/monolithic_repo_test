export type IEventContext = {
  principalID: string;
  requestID: string;
  user: string; //NOTE: This value is base64-encoded JSON. Do not derive from IUser!
};

export type IRequest = {
  context: IEventContext;
  headers: Record<string, string | undefined>;
  httpMethod: string;
  resourcePath: string;
  resourceURI: string;
  dryRun?: any;
  pathParams?: Record<string, string>;
  queryParams?: Record<string, string>;
  requestBody?: any;
  requestURI?: string;
};
