import * as uuid from "uuid";

import {
  Context,
  loadConfig,
  RoleCode,
  UserBase as User,
  Utils,
  type IConfig,
  type IContext,
  type IDependencies,
} from "@core/common";
import { setContextOnParams } from "@core/common/src/classes/Context";
import { CenterLogger } from "@core/logger";

export function getCtxMock(useLogger: boolean, params?: IDependencies, config?: IConfig): IContext {
  const env = process.env.TSID_ENVIRONMENT || "dev";

  const mappings = Utils.loadJSON("../mock/mapping/cf-mappings.json");
  const currentMapping = mappings.Mappings.Config[env];
  process.env.DB_ENV = currentMapping.dbEnv;

  let updatedConfig = config;

  if (!config) {
    updatedConfig = loadConfig(env);
  }

  const ctx: IContext = new Context(
    new User({
      // This is missing properties but good enough for scripts)
      ID: "synthetic-user-id",
      orgID: uuid.v4(),
      loginID: "testuser@auto.domain",
      firstName: "testuser",
      lastName: "synthesized",
      emailAddress: "testuser@auto.domain",
      roles: [RoleCode.SP],
      toggles: [],
      cards: [],
    }),
    useLogger ? new CenterLogger("MockService", "0.0.0") : undefined,
    updatedConfig,
    params,
  );

  // This isn't part of Context, but is part of IContext that we want to mock.
  ctx.lambdaContext = {
    getRemainingTimeInMillis: () => {
      return 10000;
    },
  } as any;

  // Ensure that the params are properly bonded to this ctx instance
  setContextOnParams(ctx);

  return ctx;
}
