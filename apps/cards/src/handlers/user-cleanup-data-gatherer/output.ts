import type { SendMessageBatchRequestEntry } from "aws-sdk/clients/sqs";

export const getSQSEntries = (
  cardIDs: string[],
  cardRequestIDs: string[],
  orgID: string,
): SendMessageBatchRequestEntry[] => {
  const entries: SendMessageBatchRequestEntry[] = cardIDs.map((cardID) => ({
    Id: cardID,
    MessageBody: JSON.stringify({ type: "card", ID: cardID, orgID }),
  }));

  entries.push(
    ...cardRequestIDs.map((cardRequestID) => ({
      Id: cardRequestID,
      MessageBody: JSON.stringify({ type: "card-request", ID: cardRequestID, orgID }),
    })),
  );

  return entries;
};
