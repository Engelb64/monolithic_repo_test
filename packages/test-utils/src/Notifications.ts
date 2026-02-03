import { API } from "./API";
import type { APICallback } from "./Types";

export class Notifications extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "notifications", accessToken);
  }
}
