import type { DefaultApprover } from "@core/center-sdk";
import type { IContext } from "@core/common";
import type { ILogger } from "@core/logger";

import type { DbEventName } from "../domain";
import type { DefaultApproverUpsertRequest, UserDefaultApprover } from "../domain/defaultApprover";
import type { IController } from "../ports/controller";
import type { ISchedulerGateway, ISNSGateway } from "../ports/gateway";
import type { IRepository } from "../ports/repository";
import { defaultApproverCreateEventBridgeFunc } from "./defaultApproverCreateEventBridge";
import { defaultApproverDBStreamFunc } from "./defaultApproverDBStream";
import { defaultApproverUpdateByScheduleEventFunc } from "./defaultApproverUpdateRecordByScheduleEvent";
import { defaultApproverUpdateUserFunc } from "./defaultApproverUpdateUser";
import { defaultApproverUpsertFunc } from "./defaultApproverUpsert";

/**
 * Represents the dependencies required by the DefaultApproverController.
 *
 * @property {ILogger} logger - Interface for logging messages and errors.
 * @property {ISNSGateway} snsGateway - (Optional) Interface for sending notifications using AWS SNS.
 * @property {IRepository} dbRepository - (Optional) Interface for interacting with the database, providing methods for data retrieval and manipulation.
 */
type DefaultApproverControllerDependencies = {
  dbRepository: IRepository;
  logger: ILogger;
  schedulerGateway: ISchedulerGateway;
  snsGateway: ISNSGateway;
  ctx?: IContext;
};

/**
 * Represents the controller responsible for orchestrating operations
 * related to default approvers. This controller defines the primary actions
 * and utilizes services and gateways for more specific operations.
 */
export class DefaultApproverController implements IController {
  /**
   * Represents the gateway responsible for publishing messages to AWS SNS.
   */
  snsGateway: ISNSGateway;

  schedulerGateway: ISchedulerGateway;

  /**
   * Represents the repository responsible for updating records in the database.
   */
  dbRepository: IRepository;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Provides logger.
   */
  ctx?: IContext;

  /**
   * Processes changes in the `DefaultApprover` database stream.
   *
   * @param {DbEventName} event - The type of event that can occur (ex. 'INSERT').
   * @param {DefaultApprover} newImage - The new image of the `DefaultApprover` after the change.
   * @param {DefaultApprover} oldImage - The old image of the `DefaultApprover` before the change.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverDBStream: (
    event: DbEventName,
    newImage?: DefaultApprover,
    oldImage?: DefaultApprover,
  ) => Promise<void>;

  /**
   * Updates `DefaultApprover` using provided data in the event.
   *
   * @param {DefaultApproverUpsertRequest} event - The Default Approver upsert request.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverUpsert: (event: DefaultApproverUpsertRequest) => Promise<UserDefaultApprover>;

  /**
   * Updates `DefaultApprover` using provided data in the event.
   *
   * @param {DefaultApprover} event - The Default Approver used to update user.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverUpdateUser: (defaultApprover: DefaultApprover) => Promise<void>;

  /**
   * Creates scheduler event using provided data in the event.
   *
   * @param {DefaultApprover} defaultApprover - The Default Approver from sqs message.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverCreateEventBridge: (defaultApprover: DefaultApprover) => Promise<void>;

  /**
   * Updates `DefaultApprover` status to pending using provided data from schedule event.
   *
   * @param {DefaultApprover} defaultApprover - The Default Approver from scheduler event.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverUpdateRecordByScheduleEvent: (defaultApprover: DefaultApprover) => Promise<void>;

  /**
   * Initializes a new instance of the `DefaultApproverController` class.
   *
   * @param {DefaultApproverControllerDependencies} deps - The dependencies required for the DefaultApproverController.
   */
  constructor(deps: DefaultApproverControllerDependencies) {
    const { ctx, logger, snsGateway, schedulerGateway, dbRepository } = deps;

    this.ctx = ctx;
    this.logger = logger;
    this.snsGateway = snsGateway;
    this.dbRepository = dbRepository;
    this.schedulerGateway = schedulerGateway;

    this.defaultApproverDBStream = defaultApproverDBStreamFunc(this);
    this.defaultApproverUpsert = defaultApproverUpsertFunc(this);
    this.defaultApproverCreateEventBridge = defaultApproverCreateEventBridgeFunc(this);
    this.defaultApproverUpdateRecordByScheduleEvent =
      defaultApproverUpdateByScheduleEventFunc(this);
    this.defaultApproverUpdateUser = defaultApproverUpdateUserFunc(this);
  }
}
