import _ from "lodash";

import { ApiResponse } from "@core/service";

export default class MockAPI {
  static registeredAPIs: Record<
    string,
    Record<
      string,
      {
        calls: number;
        response: any;
      }
    >
  > = {};

  static missingCount = 0;

  static register(method: string, url: string, response: any, error: any = null) {
    const data = { response, error, calls: 0 };
    MockAPI.registeredAPIs[url] = { [method]: data };

    return data;
  }

  static clear() {
    MockAPI.registeredAPIs = {};
    MockAPI.missingCount = 0;
  }

  static request = (params: any, done: any): void => {
    const path = `registeredAPIs["${params.url}"].${params.method}`;
    const data = _.get(MockAPI, path);
    if (data) {
      data.calls++;
      return done(data.error, data.response, _.get(data.response, "body"));
    } else {
      MockAPI.missingCount++;
      console.log(`Missing api in mock ${params.method} ${params.url}`);
      return done(ApiResponse.notFound(), null, null);
    }
  };
}
