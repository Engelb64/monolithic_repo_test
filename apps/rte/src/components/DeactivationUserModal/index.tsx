import { useCallback, useMemo, useState } from "react";

import { RoleCode } from "@core/access-checker";
import { Notifier } from "@core/ui-legacy";

import { isEntitled } from "../../utils/entitlements";
import API from "../../services/rest/api";
import useDeactivateUserJob from "./hooks/useDeactivateUserJob";
import { ModalStyled } from "./styles";
import type { DeactivationUserModalProps } from "./types";

const DeactivateUserModal = ({
  userID,
  userName,
  roles,
  onClose,
  onDeactivate,
}: DeactivationUserModalProps) => {
  const deactivateUser = useDeactivateUserJob(userID);
  const [deactivating, setDeactivating] = useState(false);
  const isGuest = useMemo(
    () =>
      isEntitled(
        { roles },
        {
          roles: [RoleCode.guestTraveler],
        },
      ),
    [roles],
  );

  const handleOk = useCallback(async () => {
    try {
      setDeactivating(true);
      
      // Make REST call to get headers with card processing info
      let cardProcessingResult: {adminLockedCount: number, closedCount: number, processingMode?: string} | null = null;
      try {
        const restResponse = await API.delete(`/users/v3.0/${userID}`);
        if (restResponse?.headers) {
          const cardResultHeader = restResponse.headers['X-Card-Processing-Result'] || restResponse.headers['x-card-processing-result'];
          if (cardResultHeader) {
            try {
              cardProcessingResult = JSON.parse(cardResultHeader);
            } catch (error) {
              // eslint-disable-next-line no-console
              console.warn('Failed to parse card processing result:', error);
            }
          }
        }
      } catch (restError) {
        // If REST fails, we'll still try GraphQL and show generic message
        // eslint-disable-next-line no-console
        console.warn('REST call failed, falling back to GraphQL only:', restError);
      }

      // Update GraphQL cache (this will also deactivate the user if REST failed)
      await deactivateUser();

      // Show dynamic notification based on card processing results
      if (cardProcessingResult && cardProcessingResult.processingMode === 'async') {
        // Message for async processing (current production system)
        Notifier.notification({
          type: "success",
          message: `User deactivated`,
          description: `The user has been deactivated successfully. Cards will be processed automatically in the background.`,
        });
      } else if (cardProcessingResult && cardProcessingResult.adminLockedCount > 0) {
        // Special message when there are admin-locked cards (future enhancement)
        Notifier.notification({
          type: "warning",
          message: "User deactivated - Manual card closure required",
          description: `${cardProcessingResult.adminLockedCount} card${cardProcessingResult.adminLockedCount > 1 ? 's' : ''} ${cardProcessingResult.adminLockedCount > 1 ? 'were' : 'was'} admin-locked due to pending authorizations and will need to be closed manually later.`,
        });
      } else {
        // Normal message when all cards closed successfully or no card info available
        Notifier.notification({
          type: "success",
          message: `User deactivated`,
          description: `The user has been deactivated successfully.`,
        });
      }

      onDeactivate();
    } catch (e: unknown) {
      const isErrWithMessage =
        e && typeof e === "object" && "message" in e && typeof e.message === "string";
      const description =
        isErrWithMessage && (e as Error).message.includes("Support User")
          ? "Can not deactivate Center Support user."
          : "Some cards cannot be closed at this time. Please close them manually before trying again.";
      Notifier.notification({
        type: "error",
        message: `User could not be deactivated`,
        description,
      });

      onClose();
    } finally {
      setDeactivating(false);
    }
  }, [deactivateUser, onClose, onDeactivate]);

  const handleCancel = useCallback(() => {
    if (deactivating) {
      return;
    }

    onClose();
  }, [deactivating, onClose]);

  return (
    <ModalStyled
      {...{
        visible: true,
        title: `Deactivate ${userName}?`,
        okText: "Deactivate",
        onCancel: handleCancel,
        onOk: handleOk,
        okButtonProps: {
          type: "danger",
          loading: deactivating,
          "data-testid": "deactivate-btn",
        },
        cancelButtonProps: {
          type: "cancel",
          "data-testid": "cancel-deactivation-btn",
          style: {
            display: deactivating ? "none" : "unset",
          },
        },
      }}
    >{`All cards ${
      isGuest ? "and card requests " : " "
    }associated with this user will be closed and the user’s account will be deactivated. We recommend you review any approval rules involving this user.`}</ModalStyled>
  );
};

export default DeactivateUserModal;
