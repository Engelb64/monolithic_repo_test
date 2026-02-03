import type { IUser } from "@core/common";

import type { NotificationRecipient } from "../notifications";

export type DirectoryEntry = Omit<NotificationRecipient, "ID"> &
  Pick<IUser, "emailStatus"> & {
    env: string;

    /** For some long forgotten reason, this type uses userID instead of ID */
    userID: string;
  };
