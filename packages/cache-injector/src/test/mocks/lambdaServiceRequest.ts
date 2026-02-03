import { Services } from "@core/common";

export default class LambdaServiceRequest extends Services.LambdaServiceRequest {
  static mockedCostCentersResponse: any[] | { items: any[] } = [];
  static mockedExpenseTypesResponse: any[] | { items: any[] } = [];
  static mockedUsersResponse: any[] | { items: any[] } = [];

  queryParams: Record<string, string> = {};

  async send(): Promise<any> {
    const match = this.lambdaFunctionName.match(/([a-z\-]+)-v3/);
    if (match && match.length > 1) {
      switch (match[1]) {
        case "costcenters":
          return LambdaServiceRequest.mockedCostCentersResponse;
        case "expenses":
          return LambdaServiceRequest.mockedExpenseTypesResponse;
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
