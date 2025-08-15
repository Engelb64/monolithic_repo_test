import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Modal, Notifier } from "@core/ui-legacy";

import { DEACTIVATE_COST_CENTER } from "../../services/graphql/mutations";
import { GET_COST_CENTERS_LIST } from "../../services/graphql/queries";
import * as Routes from "../../utils/routes";

const PreventDeactivateModal = styled(Modal)`
  .ant-btn-cancel {
    visibility: hidden !important;
  }
`;

const DeactivateCostCenterModal = (props) => {
  const {
    costCenter,
    id,
    disableDialog,
    preventDisableDialog,
    setDisableDialog,
    setPreventDisableDialog,
    history,
    preventDisableDialogMessage,
    setPreventDisableDialogMessage,
  } = props;

  const [deactivateCostCenter, { loading }] = useMutation(DEACTIVATE_COST_CENTER, {
    awaitRefetchQueries: true,
    refetchQueries: [
      {
        query: GET_COST_CENTERS_LIST,
      },
    ],
    variables: { id },
    update: (cache) => {
      try {
        const prev = cache.readQuery({
          query: GET_COST_CENTERS_LIST,
          variables: { archived: false },
        });
        cache.writeQuery({
          query: GET_COST_CENTERS_LIST,
          variables: { archived: false },
          data: {
            costCenters: prev.costCenters.filter((cc) => cc.ID !== id),
          },
        });
      } catch {
        // we don't need to fix query
      }
    },
    onCompleted: () => {
      setDisableDialog(false);
      Notifier.notification({
        type: "success",
        message: `Cost center deactivated`,
        description: `The cost center "${costCenter.name}" has been deactivated.
        `,
      });
      if (history) {
        history.push(Routes.COST_CENTERS);
      }
    },
    onError: () => {
      setDisableDialog(false);
      Notifier.notification({
        type: "error",
        message: "Error",
        description:
          "We have encountered an issue deactivating this Cost Center, please contact Center Support at support@getcenter.com",
      });
    },
  });

  const onHandleDisable = async () => {
    await deactivateCostCenter(id);
  };

  const onCancel = (hook) => hook(false);

  const handleClosePreventDeactivateModal = () => {
    onCancel(setPreventDisableDialog);
    setPreventDisableDialogMessage("");
  };

  return (
    <>
      <Modal
        visible={disableDialog}
        title="Deactivate cost center?"
        okText="Deactivate"
        onOk={() => onHandleDisable()}
        okButtonProps={{
          type: "danger",
          loading,
          "data-testid": "deactivate-btn",
        }}
        onCancel={() => onCancel(setDisableDialog)}
        cancelButtonProps={{ type: "cancel", disabled: loading }}
      >
        The cost center will no longer be available on expenses. Cost center data will still be
        attached to expenses in the past. If this cost center has child cost centers, the child cost
        centers will move up to the parent level.
      </Modal>
      <PreventDeactivateModal
        visible={preventDisableDialog}
        title="This cost center can not be deactivated"
        okText="Ok"
        onOk={handleClosePreventDeactivateModal}
        onCancel={handleClosePreventDeactivateModal}
        cancelButtonProps={{ type: "cancel" }}
      >
        {preventDisableDialogMessage}
      </PreventDeactivateModal>
    </>
  );
};

DeactivateCostCenterModal.propTypes = {
  costCenter: PropTypes.object,
  id: PropTypes.string,
  disableDialog: PropTypes.bool,
  preventDisableDialog: PropTypes.bool,
  setDisableDialog: PropTypes.func,
  setPreventDisableDialog: PropTypes.func,
  history: PropTypes.object,
  preventDisableDialogMessage: PropTypes.string,
  setPreventDisableDialogMessage: PropTypes.func,
};

export default DeactivateCostCenterModal;
