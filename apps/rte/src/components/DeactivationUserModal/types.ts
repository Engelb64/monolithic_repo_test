import type { RoleCode } from "@core/access-checker";

export type DeactivationUserModalProps = {
  onClose: () => void;
  onDeactivate: () => void;
  roles: RoleCode[];
  userID: string;
  userName: string;
};

export type GetCardIDsQueryResponse = {
  cards: {
    items: {
      ID: string;
    }[];
  };
};

export type GetCardRequestIDsQueryResponse = {
  cardRequestSearch: {
    ID: string;
  }[];
};

export type CreateJobMutationResponse = {
  createBulkJob: {
    ID: string;
  };
};

export type CreateJobInput = {
  operationType: string;
  operations: string[];
};
