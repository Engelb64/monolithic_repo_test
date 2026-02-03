import type { ICostCenter } from "@core/center-sdk";
import {
  ITravelArrangerScope,
  ITravelArrangerUserTypes,
  RoleCode,
  Services,
  type IUser,
} from "@core/common";

export default class LambdaServiceRequest extends Services.LambdaServiceRequest {
  static mockedCostCentersResponse: ICostCenter[] = [];
  static mockedUsersResponse: { items: Partial<IUser>[] } = {
    items: [],
  };

  queryParams: Record<string, string> = {};

  async send(): Promise<any> {
    const match = this.lambdaFunctionName.match(/([a-z\-]+)-v3/);
    if (match && match.length > 1) {
      switch (match[1]) {
        case "costcenters":
          return LambdaServiceRequest.mockedCostCentersResponse;
        case "users":
          return LambdaServiceRequest.mockedUsersResponse;
        default:
          throw new Error("unknown lambda function name in lambdaServiceRequest mock");
      }
    } else {
      throw new Error("unknown lambda function name in lambdaServiceRequest mock");
    }
  }
}
