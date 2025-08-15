import type { DefaultApprover } from "@core/center-sdk";

import type { DefaultApproverController } from "./base";

/**
 * Factory function to create a handler for updating Default Approver.
 *
 * This function returns a higher-order function that encapsulates the `DefaultApproverController` instance.
 * The returned function is specifically tailored to handle `DefaultApproverUpsertRequest` objects, which
 * are expected to carry all necessary information to perform an update operation on Default Approver.
 *
 * @param controller - An instance of the `DefaultApproverController` that encapsulates
 *                                             the dependencies and functionalities required to update the
 *                                             Default Approver, including access to the appropriate
 *                                             database repository methods.
 * @returns A function that accepts a `DefaultApproverUpsertRequest` object as a parameter and
 *                     returns a Promise, which resolves to void upon successful execution of the update
 *                     operation or throws an error if the update fails.
 */
export const defaultApproverCreateEventBridgeFunc =
  (controller: DefaultApproverController) =>
  async (defaultApprover: DefaultApprover): Promise<void> => {
    await controller.schedulerGateway.createScheduleEvent(defaultApprover);
  };
