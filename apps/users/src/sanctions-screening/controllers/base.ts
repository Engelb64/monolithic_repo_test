import type { IContext } from "@core/common";
import type { ILogger } from "@core/logger";

import type { SanctionScreeningMessage } from "../adapters/queue/base";
import type { UserSanctionStatus } from "../adapters/types/base";
import type { IController } from "../ports/controller";
import {
  sanctionScreeningProcessFailedFunc,
  sanctionScreeningProcessUpdateUserEventFunc,
} from "./sanctionScreeningProcessUpdateUser";

type SanctionScreeningProcessDependencies = {
  logger: ILogger;
  ctx?: IContext;
};

export class SanctionScreeningProcessController implements IController {
  logger: ILogger;

  ctx?: IContext;

  performUserSanctionCheck: (
    sanctionScreeningMessage: SanctionScreeningMessage,
  ) => Promise<UserSanctionStatus | null>;

  markUserNotValidated: (
    sanctionScreeningMessage: SanctionScreeningMessage,
  ) => Promise<UserSanctionStatus>;

  constructor(deps: SanctionScreeningProcessDependencies) {
    const { ctx, logger } = deps;

    this.ctx = ctx;
    this.logger = logger;

    this.performUserSanctionCheck = sanctionScreeningProcessUpdateUserEventFunc(this);
    this.markUserNotValidated = sanctionScreeningProcessFailedFunc(this);
  }
}
