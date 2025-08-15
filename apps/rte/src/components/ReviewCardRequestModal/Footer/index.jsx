import { useCallback } from "react";
import { isNil, parseInt } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button } from "@core/ui-legacy";
import { convertToPennies } from "@core/ui-legacy/utils";

import { APPROVE_CARD_REQUEST, DENY_CARD_REQUEST } from "../../../services/graphql/mutations";
import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import { ApprovedText, DeniedText } from "./styles";

const Footer = ({
  cardRequest,
  form,
  cardRequestLoading,
  onClose,
  refetchQueries,
  onCompleted,
}) => {
  const [deny, { loading: denyInProgress, client }] = useMutation(DENY_CARD_REQUEST, {
    onCompleted: ({ denyCardRequest }) => {
      if (onCompleted) onCompleted(client, denyCardRequest);
    },
  });
  const [approve, { loading: approveInProgress }] = useMutation(APPROVE_CARD_REQUEST, {
    onCompleted: ({ approveCardRequest }) => {
      if (onCompleted) onCompleted(client, approveCardRequest);
    },
  });

  const handleProcessing = useCallback(
    (status) => {
      form.validateFields((err, values) => {
        if (!isNil(err) || isNil(cardRequest)) {
          return;
        }

        if (status === CARD_REQUEST_STATUS.APPROVED) {
          const { limit } = values;
          const limitWithoutCommas = limit.replace(/,/g, "");
          const limitAsNumber = parseInt(limitWithoutCommas);

          approve({
            variables: {
              cardRequestID: cardRequest.ID,
              limit: convertToPennies(limitAsNumber),
            },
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

  if (cardRequest?.status === CARD_REQUEST_STATUS.DENIED) {
    return (
      <>
        <DeniedText>Card request denied</DeniedText>
        <Button {...{ type: "primary", onClick: onClose }}>Close</Button>
      </>
    );
  }

  if (cardRequest?.status === CARD_REQUEST_STATUS.APPROVED) {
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
          disabled: cardRequestLoading || approveInProgress,
          loading: denyInProgress,
          onClick: handleDeny,
        }}
      >
        Deny
      </Button>
      <Button
        {...{
          type: "primary",
          disabled: cardRequestLoading || denyInProgress,
          loading: approveInProgress,
          onClick: handleApprove,
        }}
      >
        Approve
      </Button>
    </>
  );
};

Footer.propTypes = {
  cardRequest: PropTypes.object,
  form: PropTypes.object.isRequired,
  cardRequestLoading: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  refetchQueries: PropTypes.array,
  onCompleted: PropTypes.func,
};

export default Footer;
