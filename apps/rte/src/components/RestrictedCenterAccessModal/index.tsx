import { useState } from "react";
import { useApolloClient } from "react-apollo";

import { Notifier } from "@core/ui-legacy";

import { cardStatusCodesEnums as CARD_STATUS } from "../../utils";
import useExecuteBulkJob from "../DeactivationUserModal/hooks/useExecuteBulkJob";
import { GET_OPEN_CARD_IDS } from "../DeactivationUserModal/queries";
import type { GetCardIDsQueryResponse } from "../DeactivationUserModal/types";
import { ModalStyled } from "./styles";

export type RestrictedCenterAccessModalProps = {
  onClose: () => void;
  onSave: () => void;
  userID: string;
};

const KEY_PREFIX = "UPDATE_USER_LOCK_CARDS_JOB";
const RestrictedCenterAccessModal = ({
  userID,
  onClose,
  onSave,
}: RestrictedCenterAccessModalProps) => {
  const client = useApolloClient();
  const executeJobInternal = useExecuteBulkJob(`${KEY_PREFIX}:${userID}`);
  const [cardsLokingLoader, setCardsLokingLoader] = useState(false);

  const onOk = async () => {
    try {
      setCardsLokingLoader(true);

      const queryResponse = await client.query<GetCardIDsQueryResponse>({
        query: GET_OPEN_CARD_IDS,
        variables: {
          userID,
        },
        fetchPolicy: "network-only",
      });

      if (queryResponse.data.cards.items.length === 0) {
        return;
      }

      await executeJobInternal({
        operationType: "cardsChangeStatus",
        operations: queryResponse.data.cards.items.map(({ ID }) =>
          JSON.stringify({ ID, statusCode: CARD_STATUS.Inactive }),
        ),
      });
    } catch {
      Notifier.notification({
        type: "error",
        message: `User cards could not be locked`,
        description: `The existing card(s) could not be locked. Please manually lock them from the user profile if needed.`,
      });
    } finally {
      setCardsLokingLoader(false);
      onSave();
    }
  };

  return (
    <ModalStyled
      {...{
        visible: true,
        title: `Restricted Center access`,
        okText: "Ok",
        onCancel: onClose,
        onOk,
        okButtonProps: {
          loading: cardsLokingLoader,
          "data-testid": "lock-cards-btn",
        },
        cancelButtonProps: {
          type: "cancel",
          "data-testid": "cancel-lock-cards-btn",
          style: {
            display: cardsLokingLoader ? "none" : "unset",
          },
        },
      }}
    >
      Please note that this user will no longer have access to Center and all of their cards will be
      automatically locked.
    </ModalStyled>
  );
};

export default RestrictedCenterAccessModal;
