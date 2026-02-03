// Compatibility for services still looking here instead of cid-common

// Classes
export * as ApiGateway from "./classes/ApiGateway";
export { Authorizer } from "./classes/Authorizer";
export { LambdaApi } from "./classes/LambdaApi";
export { UserAuthorizer } from "./classes/UserAuthorizer";
export { MicroService } from "./classes/MicroService";
export { RouteHandler, type HttpMethod } from "./classes/RouteHandler";
export * as Validators from "./classes/Validators";
export { Cognito } from "./classes/Cognito";
export {
  S3UtilsV2,
  ApiResponse,
  type IApiResponse,
  type IPaginatedResponse,
  type IPaginatedResponseMeta,
} from "@core/common";
export { SNSPublisher } from "./classes/SNSPublisher";

// Interfaces
export { type IAuth0Config } from "./interfaces/Auth0";
