import type { IContext } from "../interfaces/Types";

export type IServiceRequest = {
  ctx: IContext;
  httpMethod: string;
  send(done?: (err?: Error, result?: any) => void): Promise<any>;
  validMethods: string[];

  body?: any;
};
