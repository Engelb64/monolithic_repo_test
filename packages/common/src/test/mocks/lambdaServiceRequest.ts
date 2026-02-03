import { LambdaServiceRequest } from "../../classes/LambdaServiceRequest";
import type { IContext } from "../../index";

export default class TestLambdaServiceRequest extends LambdaServiceRequest {
  static mockedCostCentersResponse: any[] | { items: any[] } = [];
  static mockedExpenseTypesResponse: any[] | { items: any[] } = [];
  static mockedUsersResponse: any[] | { items: any[] } = [];
  static mockedCardsResponse: any = {
    Payload: JSON.stringify({ statusCode: 404, body: "Not found." }),
  };

  constructor(lambdaFunctionName: string, httpMethod: string, resourcePath: string, ctx: IContext) {
    super(lambdaFunctionName, httpMethod, resourcePath, ctx);
  }

  invoke(params: any, done: (err: any, response: any) => void): any {
    const match = this.lambdaFunctionName.match(/([a-z\-]+)-v3/);
    if (match && match.length > 1) {
      switch (match[1]) {
        case "costcenters":
          return done(null, TestLambdaServiceRequest.mockedCostCentersResponse);
        case "expenses":
          return done(null, TestLambdaServiceRequest.mockedExpenseTypesResponse);
        case "users":
          return done(null, TestLambdaServiceRequest.mockedUsersResponse);
        case "cards":
          return done(null, TestLambdaServiceRequest.mockedCardsResponse);
        default:
      }
    } else {
      throw new Error("unknown lambda function name in lambdaServiceRequest mock");
    }
  }
}
