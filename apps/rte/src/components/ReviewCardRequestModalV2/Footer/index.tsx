import { useCallback } from "react";
import type { WrappedFormUtils } from "antd/lib/form/Form";
import type { PureQueryOptions } from "apollo-client";
import { isNil, parseInt } from "lodash";
import { useMutation, type OperationVariables, type RefetchQueriesFunction } from "react-apollo";

import { Button } from "@core/ui-legacy";
import { convertToPennies } from "@core/ui-legacy/utils";

import { APPROVE_CARD_REQUEST, DENY_CARD_REQUEST } from "../../../services/graphql/mutations";
import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import type { CardRequest } from "../types";
import { ApprovedText, DeniedText } from "./styles";

type FooterProps = {
  cardRequest: CardRequest;
  form: WrappedFormUtils;
  loading: boolean;
  onClose: () => void;
  onRequestCompleted: () => void;
  refetchQueries: (string | PureQueryOptions)[] | RefetchQueriesFunction;
};

const Footer = ({
  cardRequest,
  form,
  loading,
  onClose,
  refetchQueries,
  onRequestCompleted,
}: FooterProps) => {
  const options = {
    onCompleted: onRequestCompleted,
  };
  const [deny, { loading: denyInProgress }] = useMutation(DENY_CARD_REQUEST, options);
  const [approve, { loading: approveInProgress }] = useMutation(APPROVE_CARD_REQUEST, options);

  const handleProcessing = useCallback(
    (status) => {
      form.validateFields((err, values) => {
        if (!isNil(err) || isNil(cardRequest)) {
          return;
        }

        if (status === CARD_REQUEST_STATUS.APPROVED) {
          const { limit, cardFormat, shippingMethod, firstName, lastName } = values;
          const limitWithoutCommas = limit.replace(/,/g, "");
          const limitAsNumber = parseInt(limitWithoutCommas);
          const variables: OperationVariables = {
            cardRequestID: cardRequest.ID,
            limit: convertToPennies(limitAsNumber),
            cardFormat,
            shippingMethod,
            firstName,
            lastName,
          };

          approve({
            variables,
            refetchQueries,
            awaitRefetchQueries: true,
          });
        } else {
          deny({
            variables: {
              cardRequestID: cardRequest.ID,
            },
            refetchQueries,
            awaitRefetchQueries: true,
          });
        }
      });
    },
    [approve, cardRequest, deny, form, refetchQueries],
  );

  const handleDeny = useCallback(
    () => handleProcessing(CARD_REQUEST_STATUS.DENIED),
    [handleProcessing],
  );

  const handleApprove = useCallback(
    () => handleProcessing(CARD_REQUEST_STATUS.APPROVED),
    [handleProcessing],
  );

  if (cardRequest?.status === CARD_REQUEST_STATUS.DENIED && !loading) {
    return (
      <>
        <DeniedText>Card request denied</DeniedText>
        <Button {...{ type: "primary", onClick: onClose }}>Close</Button>
      </>
    );
  }

  if (cardRequest?.status === CARD_REQUEST_STATUS.APPROVED && !loading) {
    return (
      <>
        <ApprovedText>Card request approved</ApprovedText>
        <Button {...{ type: "primary", onClick: onClose }}>Close</Button>
      </>
    );
  }

  return (
    <>
      <Button
        {...{
          type: "deny",
          disabled: loading || approveInProgress,
          loading: denyInProgress,
          onClick: handleDeny,
        }}
      >
        Deny
      </Button>
      <Button
        {...{
          type: "primary",
          disabled: loading || denyInProgress,
          loading: approveInProgress,
          onClick: handleApprove,
        }}
      >
        Approve
      </Button>
    </>
  );
};

export default Footer;
