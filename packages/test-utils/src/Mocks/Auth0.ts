import { Utils } from "@core/common";

export class WebAuth {
  signup(userInfo: any, done: (arg0: null, arg1: { Id: string }) => any) {
    return done(null, { Id: Utils.newID() });
  }
}
