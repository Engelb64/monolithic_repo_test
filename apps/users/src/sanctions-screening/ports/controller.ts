import type { SanctionScreeningMessage } from "../adapters/queue/base";
import type { UserSanctionStatus } from "../adapters/types/base";

/**
 * `IController` interface represents the primary contract for controllers
 * handling various actions related to `SanctionScreening`.
 */
export type IController = {
  /**
   * Updates the `SanctionStatus` to ValidationError for the user specified in the event.
   *
   * @param {string} event - The user ID to update the sanction status for.
   * @returns {Promise<UserSanctionStatus>} A promise that resolves with the user's sanction status
   */
  markUserNotValidated: (
    sanctionScreeningMessage: SanctionScreeningMessage,
  ) => Promise<UserSanctionStatus>;

  /**
   * Updates the `SanctionStatus` for the user specified in the event.
   *
   * @param {SanctionScreeningMessage} sanctionScreeningMessage - The message containing user ID to update the sanction status for.
   * @returns {Promise<UserSanctionStatus | null>} A promise that resolves with the user's sanction status or null if not found.
   */
  performUserSanctionCheck: (
    sanctionScreeningMessage: SanctionScreeningMessage,
  ) => Promise<UserSanctionStatus | null>;
};
