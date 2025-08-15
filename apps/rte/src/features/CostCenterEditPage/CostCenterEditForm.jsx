import { get } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button, Form } from "@core/ui-legacy";

import CostCenterPageForm from "../../components/Forms/CostCenterPageForm";
import { UPDATE_COST_CENTER } from "../../services/graphql/mutations";
import { GET_COST_CENTERS_LIST } from "../../services/graphql/queries";

const CostCenterEditForm = ({
  form,
  costCenter,
  costCenters,
  onSaveComplete,
  onSaveError,
  onCancel,
  history,
}) => {
  const [updateCostCenter, { loading }] = useMutation(UPDATE_COST_CENTER);
  const handleUpdateCostCenter = (input) => {
    const mutationParams = {
      variables: { id: costCenter.ID, input },
      update: (cache, { data: { updateCostCenter: updatedCostCenter } }) => {
        try {
          const prev = cache.readQuery({
            query: GET_COST_CENTERS_LIST,
          });
          const prevCostCenterIndex = prev.costCenters.findIndex(
            (item) => item.ID === costCenter.ID,
          );
          const { name, parentID } = updatedCostCenter;
          prev.costCenters[prevCostCenterIndex] = {
            ...prev.costCenters[prevCostCenterIndex],
            name,
            parentID,
            spenders: updatedCostCenter.spenders,
          };
          cache.writeQuery({
            query: GET_COST_CENTERS_LIST,
            variables: { archived: false },
            data: {
              costCenters: prev.costCenters,
            },
          });
        } catch (e) {
          console.error(e);
        }
      },
    };
    updateCostCenter(mutationParams)
      .then(() => {
        if (onSaveComplete) onSaveComplete();
      })
      .catch(() => {
        if (onSaveError) onSaveError();
      });
  };

  const handleCancel = () => {
    if (onCancel) {
      onCancel();
    }
  };

  const getActions = () => [
    <Button id="cancel-btn" key="cancel-btn" type="cancel" size="large" onClick={handleCancel}>
      Cancel
    </Button>,
    <Button
      id="update-cost-center-btn"
      key="update-cost-center-btn"
      type="primary"
      size="large"
      loading={loading}
      htmlType="submit"
    >
      Save
    </Button>,
  ];

  return (
    <CostCenterPageForm
      form={form}
      costCenters={costCenters}
      costCenter={costCenter}
      actions={getActions()}
      onSave={handleUpdateCostCenter}
      isCostCenterRoot={!costCenter.parentID}
      history={history}
    />
  );
};

CostCenterEditForm.propTypes = {
  form: PropTypes.object,
  costCenters: PropTypes.array,
  costCenter: PropTypes.object,
  onSaveComplete: PropTypes.func,
  onSaveError: PropTypes.func,
  onCancel: PropTypes.func,
  history: PropTypes.object,
};

export default Form.create({
  mapPropsToFields: (props) => {
    const formData = {};
    const { costCenter } = props;

    if (!costCenter) return formData;
    const name = get(costCenter, "name", null);
    const parentID = get(costCenter, "parentID", null);
    const spenders =
      costCenter?.spendersWithNames?.map((spender) => ({
        key: spender.ID,
        label: spender.fullName,
      })) ?? [];

    formData.name = Form.createFormField({ value: name });

    formData.parentCostCenterID = Form.createFormField({ value: parentID });
    formData.parentID = Form.createFormField({ value: parentID });
    formData.spenders = Form.createFormField({ value: spenders });

    return formData;
  },
})(CostCenterEditForm);
