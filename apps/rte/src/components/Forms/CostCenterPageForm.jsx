import { useMemo, useState } from "react";
import { isEmpty } from "lodash";
import PropTypes from "prop-types";
import { useMutation } from "react-apollo";
import styled from "styled-components";

import { Button, Form, Input, Notifier } from "@core/ui-legacy";

import DeactivateCostCenterModal from "../../features/CostCenterCreatePage/DeactivateCostCenterModal";
import { UPDATE_COST_CENTER } from "../../services/graphql/mutations";
import { GET_COST_CENTERS_LIST, GET_USERS_FOR_DROPDOWN } from "../../services/graphql/queries";
import { getCostCenterDialogMessages, removeChildrenOfCostCenter } from "../../utils/costCenter";
import DataSelector from "../DataSelector";
import { ActionsStyled, ActionsWrapper, FieldWrapper, LargeFieldWrapper } from "./FormComponents";

const WrapButton = styled.div`
  margin: 1rem 0 2rem;
`;

const containerId = "cost-center-page-form";

const CostCenterPageForm = ({
  form,
  costCenter,
  costCenters,
  actions,
  onSave,
  isCostCenterRoot,
  history,
}) => {
  const filteredCostCenters = useMemo(
    () =>
      costCenter && costCenter.parentID
        ? removeChildrenOfCostCenter(costCenters, costCenter.ID).filter(
            (cc) =>
              // archived cost centers aren't valid parents
              !cc.archived,
          )
        : costCenters.filter((cc) => !cc.archived),
    [costCenter, costCenters],
  );

  const [reactivateCostCenter, { loading }] = useMutation(UPDATE_COST_CENTER, {
    refetchQueries: [
      {
        query: GET_COST_CENTERS_LIST,
        variables: {
          archived: false,
        },
      },
    ],
  });

  const archived = costCenter && costCenter.archived;

  const [disableDialog, setDisableDialog] = useState(false);
  const [preventDisableDialog, setPreventDisableDialog] = useState(false);
  const [preventDisableDialogMessage, setPreventDisableDialogMessage] = useState("");
  const handleReactivate = () => {
    const values = { ...form.getFieldsValue(), archived: false };

    /* in general spender must be empty on this step,
      because we can not reactivate cost center with spenders from ui,
      but it`s possible via bulk import, so need to add this additional mutation
    */
    if (values?.spenders?.length) {
      values.spenders = values.spenders.map(({ key }) => key);
    }

    const mutationParams = {
      variables: { id: costCenter.ID, input: values },
    };
    reactivateCostCenter(mutationParams)
      .then(() => {
        Notifier.notification({
          type: "success",
          message: "Cost Center reactivated",
          description: `The cost center ${costCenter.name} was reactivated.`,
        });
      })
      .catch(() => {
        Notifier.notification({
          type: "error",
          message: "Error",
          description: `We have encountered an issue reactivating this cost
          center, please contact center support at support@getcenter.com.`,
        });
      });
  };

  const onDisable = () => {
    const { parentID, ID } = costCenter;
    const costCentersToCheckForDuplicates = costCenters.filter((cc) => cc.parentID === parentID);
    const childrenCostCenters = costCenters.filter((cc) => cc.parentID === ID);
    const wouldHaveDuplicate = costCentersToCheckForDuplicates.some((cc) =>
      childrenCostCenters.some((childCC) => childCC.name === cc.name),
    );
    if (wouldHaveDuplicate) {
      setPreventDisableDialogMessage(
        getCostCenterDialogMessages.wouldHaveDuplicate(costCenter.name),
      );
      setPreventDisableDialog(true);
    } else if (isEmpty(costCenter.spenders)) {
      setDisableDialog(true);
    } else {
      setPreventDisableDialogMessage(getCostCenterDialogMessages.hasSpenders());
      setPreventDisableDialog(true);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    form.validateFields((err, values) => {
      if (!err && onSave) {
        onSave({
          ...values,
          spenders: values.spenders?.map(({ key }) => key),
        });
      }
    });
  };

  return (
    <>
      <Form id={containerId} onSubmit={handleSubmit} className={`${archived ? "disabled" : ""}`}>
        <FieldWrapper>
          <Form.Field
            as={Input}
            options={{
              id: "name",
              rules: [
                {
                  required: true,
                  message: "Enter the cost center name",
                },
              ],
            }}
            item={{
              label: "Name",
              form,
            }}
            element={{
              size: "large",
              disabled: archived,
              autoFocus: true,
            }}
          />
        </FieldWrapper>
        {!isCostCenterRoot && (
          <FieldWrapper>
            <Form.Field
              as={DataSelector}
              options={{
                id: "parentCostCenterID",
                rules: [
                  {
                    required: true,
                    message: "Select the parent cost center",
                  },
                ],
              }}
              item={{
                label: "Parent cost center",
                form,
              }}
              element={{
                size: "large",
                notFoundContent: "No cost center found",
                optionValue: "name",
                parentId: containerId,
                disabled: archived,
                children: filteredCostCenters,
              }}
            />
          </FieldWrapper>
        )}
        <LargeFieldWrapper>
          <Form.Field
            as={DataSelector}
            options={{
              id: "spenders",
            }}
            item={{
              label: "Spender(s)",
              form,
            }}
            element={{
              allowClear: true,
              labelInValue: true,
              size: "large",
              disabled: archived,
              notFoundContent: "No users found",
              mode: "multiple",
              queryDataField: "simpleUsers",
              query: GET_USERS_FOR_DROPDOWN,
              optionKey: "ID",
              optionValue: "fullName",
              serverSearchKey: "prefix",
            }}
          />
        </LargeFieldWrapper>
        {!isCostCenterRoot && costCenter ? (
          <WrapButton>
            {costCenter.archived ? (
              <>
                <p>This cost center is currently deactivated.</p>
                <Button
                  id="reactivate-btn"
                  data-testid="reactivate-btn"
                  type="primary"
                  size="large"
                  loading={loading}
                  onClick={handleReactivate}
                >
                  Reactivate
                </Button>
              </>
            ) : (
              <Button
                id="disable-cost-center-btn"
                key="disable-cost-center-btn"
                size="large"
                type="danger"
                ghost
                onClick={onDisable}
              >
                Deactivate Cost Center
              </Button>
            )}
          </WrapButton>
        ) : null}
        {form.isFieldsTouched() && (
          <ActionsWrapper>
            <ActionsStyled items={actions} />
          </ActionsWrapper>
        )}
      </Form>
      {costCenter && (
        <DeactivateCostCenterModal
          id={costCenter.ID}
          costCenter={costCenter}
          disableDialog={disableDialog}
          preventDisableDialog={preventDisableDialog}
          setDisableDialog={setDisableDialog}
          setPreventDisableDialog={setPreventDisableDialog}
          preventDisableDialogMessage={preventDisableDialogMessage}
          setPreventDisableDialogMessage={setPreventDisableDialogMessage}
          history={history}
        />
      )}
    </>
  );
};

CostCenterPageForm.propTypes = {
  form: PropTypes.object,
  costCenters: PropTypes.array,
  costCenter: PropTypes.object,
  onSave: PropTypes.func,
  actions: PropTypes.array,
  isCostCenterRoot: PropTypes.bool,
  history: PropTypes.object,
};

export default CostCenterPageForm;
