import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";

import { Button, Form } from "@core/ui-legacy";

import CostCenterPageForm from "../../components/Forms/CostCenterPageForm";
import { GET_COST_CENTERS_LIST } from "../../services/graphql/queries";

const CREATE_COST_CENTER = gql`
  mutation createCostCenter($input: CostCenterInput!) {
    createCostCenter(input: $input) {
      ID
      name
      externalID
      parentID
      spenders
    }
  }
`;

const CostCenterCreateForm = ({ form, costCenters, onSaveComplete, onSaveError, onCancel }) => {
  const [createCostCenter, { loading }] = useMutation(CREATE_COST_CENTER);
  const handleCreateCostCenter = (input) => {
    const mutationParams = {
      variables: { input },
      update: (cache, { data: { createCostCenter: newCostCenter } }) => {
        try {
          const prev = cache.readQuery({
            query: GET_COST_CENTERS_LIST,
          });
          cache.writeQuery({
            query: GET_COST_CENTERS_LIST,
            variables: { archived: false },
            data: {
              costCenters: prev.costCenters.push(newCostCenter),
            },
          });
          cache.writeQuery({
            query: GET_COST_CENTERS_LIST,
            data: {
              costCenters: prev.costCenters.push(newCostCenter),
            },
          });
        } catch (e) {
          console.error(e);
        }
      },
    };
    createCostCenter(mutationParams)
      .then(() => {
        if (onSaveComplete) {
          onSaveComplete();
        }
      })
      .catch((e) => {
        if (onSaveError) {
          onSaveError(e.graphQLErrors?.[0]?.message);
        }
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
      id="create-new-cost-center-btn"
      key="create-new-cost-center-btn"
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
      actions={getActions()}
      onSave={handleCreateCostCenter}
    />
  );
};

CostCenterCreateForm.propTypes = {
  form: PropTypes.object,
  costCenters: PropTypes.array,
  onSaveComplete: PropTypes.func,
  onSaveError: PropTypes.func,
  onCancel: PropTypes.func,
};

export default Form.create({})(CostCenterCreateForm);
