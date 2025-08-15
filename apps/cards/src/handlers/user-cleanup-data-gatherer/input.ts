import type { SQSEvent } from "aws-lambda";

import { MessageSchema, SQSEventRecordBodySchema } from "./schemas";

export const getArchivedUserIDsByOrgID = (event: SQSEvent): Map<string, Set<string>> => {
  return event.Records.reduce<Map<string, Set<string>>>((acc, record) => {
    const rawRecordBody: unknown = JSON.parse(record.body);
    const recordBody = SQSEventRecordBodySchema.parse(rawRecordBody);
    const rawMessage: unknown = JSON.parse(recordBody.Message);
    const message = MessageSchema.parse(rawMessage);
    const { user } = message.data;

    if (!user.archived) {
      return acc;
    }

    const userSet = acc.get(user.orgID) ?? new Set<string>();

    userSet.add(user.ID);
    acc.set(user.orgID, userSet);

    return acc;
  }, new Map());
};
