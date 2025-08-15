import { useState } from "react";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Icon, Modal, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { SET_CARD_STATUS } from "../../services/graphql/mutations";
import { cardStatusCodesEnums } from "../../utils";

const {
  Open, // Unlocked
  Closed,
  Inactive, // Locked
} = cardStatusCodesEnums;

const OverlineLabelStyled = styled(OverlineLabel)`
  margin-bottom: 1rem;
`;

const LockCardModal = ({ user, card, newStatus, onOk, ...otherProps }) => {
  const [updateCardStatus, { loading, error }] = useMutation(SET_CARD_STATUS, {
    onCompleted: () => {
      if (onOk) onOk(getSuccessCopy(newStatus, user.fullName));
    },
    onError: () => {
      setShowErrorModal(true);
    },
  });
  const [showErrorModal, setShowErrorModal] = useState(false);

  const LockedSuccess = (name) => ({
    message: `Card locked`,
    description: `${name}'s card has been locked`,
  });

  const UnlockedSuccess = (name) => ({
    message: `Card unlocked`,
    description: `${name}'s card has been unlocked.`,
  });

  const ClosedSuccess = (name) => ({
    message: `Card closed`,
    description: `${name}'s card has been closed.`,
  });

  const getCopy = (status) => {
    let title = "";
    let message = "";
    let label = "";
    let buttonType = "primary";
    let buttonText = "";
    switch (status) {
      case Open:
        title = "Are you sure you want to unlock this card?";
        message =
          "Card status will return to active and user will be able to spend on card. You can re-lock card at any time.";
        label = "Unlock card";
        buttonText = "Unlock card";
        break;
      case Inactive:
        title = "Are you sure you want to lock this card?";
        message =
          "No one can use this card while it is locked. Make sure to account for any subscriptions connected to this card. You can turn it back on anytime.";
        label = "Lock card";
        buttonText = "Lock card";
        break;
      case Closed:
        title = "Are you sure you want to close this card?";
        message =
          "Are you sure you want to close this card? Card will be removed from user’s account. You can’t undo this.";
        label = "Close card";
        buttonText = "Close card";
        buttonType = "danger";
        break;
      default:
        break;
    }
    return {
      title,
      message,
      label,
      buttonText,
      buttonType,
    };
  };

  const getErrorMessageForModal = (message, statuses) => {
    if (message?.search(/\b(card has an outstanding auth cannot stop)\b/i) > 0) {
      return `This card currently has a pending authorization. Please wait for all pending transactions on this card to settle before ${statuses[0]} this card`;
    }
    if (message?.search(/\b(Unable to change status of Stolen\/Suspected Fraud card)\b/i)) {
      return "Unable to change status of Stolen/Suspected Fraud card";
    }
    return `We are unable to ${statuses[1]} this card at the time, please contact Center Support.`;
  };

  const getErrorCopy = (status) => {
    let errorTitle = "";
    let errorMessage = "";

    switch (status) {
      case Open:
        errorTitle = "Unable to lock card";
        errorMessage = getErrorMessageForModal(error?.message, ["locking", "lock"]);
        break;
      case Inactive:
        errorTitle = "Unable to unlock card";
        errorMessage = getErrorMessageForModal(error?.message, ["unlocking", "unlock"]);
        break;
      case Closed:
        errorTitle = "Unable to close card";
        errorMessage = getErrorMessageForModal(error?.message, ["closing", "close"]);
        break;
      default:
        break;
    }
    return {
      errorTitle,
      errorMessage,
    };
  };

  const getSuccessCopy = (status, name) => {
    switch (status) {
      case Open:
        return UnlockedSuccess(name);
      case Inactive:
        return LockedSuccess(name);
      case Closed:
        return ClosedSuccess(name);
      default:
        return null;
    }
  };

  const handleConfirmSetCardStatus = async () => {
    await updateCardStatus({
      variables: { id: card.ID, statusCode: newStatus },
    });
  };

  const closeModal = () => {
    setShowErrorModal(false);
    onOk(null);
  };

  const styleLabel = { fontSize: "0.75rem", fontWeight: 700 };
  const styleText = {
    fontSize: "0.875rem",
    fontWeight: "normal",
    color: Colors.monumental,
  };

  const { title, message, label, buttonText, buttonType } = getCopy(newStatus);
  const { errorTitle, errorMessage } = getErrorCopy(newStatus);
  const cardDetails = `${user.fullName} (…${card.last4})`;

  return (
    <>
      <Modal
        {...otherProps}
        visible={!showErrorModal}
        title={title}
        okText={buttonText}
        onOk={handleConfirmSetCardStatus}
        okButtonProps={{ type: buttonType, loading }}
        cancelButtonProps={{ type: "cancel" }}
      >
        <>
          <p>{message}</p>
          <OverlineLabelStyled
            label={label}
            text={cardDetails}
            styleLabel={styleLabel}
            styleText={styleText}
          />
        </>
      </Modal>
      <Modal
        {...otherProps}
        visible={showErrorModal}
        title={
          <>
            <Icon
              type="exclamation-circle"
              theme="filled"
              style={{
                color: Colors.danger_red,
                marginRight: "0.625rem",
                fontSize: "1.375rem",
              }}
            />
            {errorTitle}
          </>
        }
        okText="Okay"
        onOk={closeModal}
        cancelButtonProps={{ style: { display: "none" } }}
      >
        {errorMessage}
      </Modal>
    </>
  );
};

LockCardModal.propTypes = {
  user: PropTypes.object.isRequired,
  card: PropTypes.object.isRequired,
  newStatus: PropTypes.string.isRequired,
  onOk: PropTypes.func,
  onError: PropTypes.func,
};

export default LockCardModal;
