import type { WrappedFormUtils } from "antd/lib/form/Form";
import type { DocumentNode } from "graphql";
import type { History } from "history";
import type { OperationVariables } from "react-apollo";

import type { BillingAddress, CardFormat, UserType } from "../../../common/types";
import type { CardRequest } from "../../CardPreview/types";

export type CardApprovalRequestModalV2Props = {
  authUser: UserType;
  form: WrappedFormUtils;
  history: History;
  onCancel: () => void;
  refetchQuery: {
    query: DocumentNode;
    variables: OperationVariables;
  };
  user: UserType;
  cardRequest?: CardRequest;
  onOk?: (name: string) => void;
  showEditCardRequestModal?: boolean;
  step?: number;
};

export type Nullable<T> = { [K in keyof T]: T[K] | null };

export type CardApprovalRequestForm = Nullable<{
  cardHolderFirstName: string;
  cardHolderFullName: string;
  cardHolderID: string;
  cardHolderLastName: string;
  cardType: CardFormat;
  customFirstName: string;
  customLastName: string;
  limit: number;
  purpose: string;
  billingAddress?: BillingAddress;
  userID?: string;
}>;
