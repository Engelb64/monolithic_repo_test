import type { IContext } from "@core/common";
import type { ILogger } from "@core/logger";
import type { SemaphoreEventData } from "@core/semaphore-manager";

import type { BulkActionInfoUpdateRequest } from "../controllers/bulkActionInfoUpdate";
import type { SemaphoreAction } from "../handlers/semaphoreUpdate";
import type { IController } from "../ports/controller";
import type {
  IRealtimeNotifierGateway,
  ISemaphoreManagerGateway,
  ISNSGateway,
} from "../ports/gateway";
import type { IRepository } from "../ports/repository";
import type { BulkActionInfo, DbEventName } from "../types";
import { bulkActionInfoDBStreamFunc } from "./bulkActionInfoDBStream";
import { bulkActionInfoUpdateFunc } from "./bulkActionInfoUpdate";
import { bulkActionRealtimeNotifierFunc } from "./bulkActionRealtimeNotifier";
import { semaphoreUpdateFunc } from "./semaphoreUpdate";

/**
 * Represents the dependencies required by the BulkActionsController.
 *
 * @property {ILogger} logger - Interface for logging messages and errors.
 * @property {ISNSGateway} snsGateway - (Optional) Interface for sending notifications using AWS SNS.
 * @property {IRealtimeNotifierGateway} realtimeNotifierGateway - (Optional) Interface for sending real-time notifications to subscribed clients.
 * @property {ISemaphoreManagerGateway} semaphoreGateway - (Optional) Interface for managing semaphores, which are used to control concurrent access to resources.
 * @property {IRepository} dbRepository - (Optional) Interface for interacting with the database, providing methods for data retrieval and manipulation.
 */
export type BulkActionsControllerDependencies = {
  logger: ILogger;
  dbRepository?: IRepository;
  realtimeNotifierGateway?: IRealtimeNotifierGateway;
  semaphoreGateway?: ISemaphoreManagerGateway;
  snsGateway?: ISNSGateway;
};

/**
 * Represents the controller responsible for orchestrating operations
 * related to bulk actions. This controller defines the primary actions
 * and utilizes services and gateways for more specific operations.
 */
export class BulkActionsController implements IController {
  /**
   * Represents the gateway responsible for publishing messages to AWS SNS.
   */
  snsGateway: ISNSGateway;

  /**
   * Represents the gateway responsible for publishing messages the third party realtime notifier service.
   */
  realtimeNotifierGateway: IRealtimeNotifierGateway;

  /**
   * Represents the repository responsible for updating records in the database.
   */
  dbRepository: IRepository;

  /**
   * Provides semaphore manager.
   */
  semaphoreGateway?: ISemaphoreManagerGateway;

  /**
   * Provides logger.
   */
  logger: ILogger;

  /**
   * Processes changes in the `BulkActionInfo` database stream.
   *
   * @param {DbEventName} event - The type of event that can occur (ex. 'INSERT').
   * @param {BulkActionInfo} newImage - The new image of the `BulkActionInfo` after the change.
   * @param {BulkActionInfo} oldImage - The old image of the `BulkActionInfo` before the change.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  bulkActionInfoDBStream: (
    event: DbEventName,
    newImage?: BulkActionInfo,
    oldImage?: BulkActionInfo,
  ) => Promise<void>;

  /**
   * Sends real-time notifications for `BulkActionInfo` changes.
   *
   * @param {string} orgId - The organization ID.
   * @param {string} message - The message of Union type.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  bulkActionRealtimeNotifier: (
    orgId: string,
    slot: string,
    message: BulkActionInfo | SemaphoreEventData,
  ) => Promise<void>;

  /**
   * Updates the semaphore data for a specific `BulkActionInfo`.
   *
   * @param {BulkActionInfo} bulkActionInfo - The `BulkActionInfo` for which the semaphore needs to be updated.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  semaphoreUpdate: (ctx: IContext, entities: string[], action: SemaphoreAction) => Promise<void>;

  /**
   * Updates `BulkActionInfo` using provided data in the event.
   *
   * @param {BulkActionInfoUpdateRequest} event - The BulkActionInfo update request.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  bulkActionInfoUpdate: (event: BulkActionInfoUpdateRequest) => Promise<void>;

  /**
   * Initializes a new instance of the `BulkActionsController` class.
   *
   * @param {BulkActionsControllerDependencies} deps - The dependencies required for the BulkActionsController.
   */
  constructor(deps: BulkActionsControllerDependencies) {
    const { logger, snsGateway, realtimeNotifierGateway, semaphoreGateway, dbRepository } = deps;

    this.logger = logger;
    // @ts-expect-error TS2322
    this.snsGateway = snsGateway;
    // @ts-expect-error TS2322
    this.realtimeNotifierGateway = realtimeNotifierGateway;
    this.semaphoreGateway = semaphoreGateway;
    // @ts-expect-error TS2322
    this.dbRepository = dbRepository;

    this.bulkActionInfoDBStream = bulkActionInfoDBStreamFunc(this);
    this.bulkActionRealtimeNotifier = bulkActionRealtimeNotifierFunc(this);
    this.semaphoreUpdate = semaphoreUpdateFunc(this);
    this.bulkActionInfoUpdate = bulkActionInfoUpdateFunc(this);
  }
}
