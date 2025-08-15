import { useEffect, useRef, useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Button, Notifier, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ComponentError from "../../components/ComponentError";
import MappingConfigurationTurnOffModal from "../../components/ExpenseFields/MappingConfigurationTurnOffModal";
import MappingConfigurationForm from "../../components/ExpenseFields/MappingRule/MappingConfigurationFormWrapper";
import MappingRuleItemsTable from "../../components/ExpenseFields/MappingRule/MappingRuleItemsTable";
import skeletonProps from "../../components/Forms/skeleton";
import PageTitle from "../../components/PageTitle";
import { UPDATE_EXPENSE_FIELD } from "../../services/graphql/mutations";
import { GET_EXPENSE_FIELD } from "../../services/graphql/queries";
import * as Routes from "../../utils/routes";
import { constructRoute, EXPENSE_FIELDS_EDIT } from "../../utils/routes";

export const EXPENSE_FIELD_CONTEXT = gql`
  query mappingConfigurationPageContext($id: ID!) {
    expenseField(id: $id) {
      ID
      name
      property
      useMultiSetMap
      mappingRuleID
      canBeUsedOn
      useMultiSetMap
      operators @client
      valuesQuery @client
    }
  }
`;

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const ButtonStyled = styled(Button)`
  margin: 0 0 1.5rem;
`;

const DividerStyled = styled.hr`
  border-color: ${Colors.lunar_gray};
  border-style: solid;
  border-width: 1px 0 0;
`;

const ExpenseFieldsMappingConfigurationPage = ({ history, match }) => {
  const {
    data = {},
    loading,
    error,
  } = useQuery(EXPENSE_FIELD_CONTEXT, {
    variables: { id: match.params.id },
    fetchPolicy: "cache-and-network",
  });
  const { expenseField } = data || {};
  const { ID, name, useMultiSetMap } = expenseField || {};

  const [isChangeRule, setChangeRuleProgress] = useState(false);
  const isChangeRuleProgress = useRef();
  isChangeRuleProgress.current = isChangeRule;

  const [needPageRefresh, setNeedPageRefresh] = useState(false);

  useEffect(() => {
    if (needPageRefresh) {
      setNeedPageRefresh(false);
    }
  }, [needPageRefresh, setNeedPageRefresh]);

  const [updateExpenseField, { loading: updateLoading }] = useMutation(UPDATE_EXPENSE_FIELD, {
    refetchQueries: [
      {
        query: GET_EXPENSE_FIELD,
        variables: { id: match.params.id },
      },
    ],
  });

  const [showMappingConfigurationTurnOffModal, setShowMappingConfigurationTurnOffModal] =
    useState(false);

  if (error) return <ComponentError size="large" />;

  const handleMappingConfigurationClick = async () => {
    try {
      await updateExpenseField({
        variables: {
          id: ID,
          input: {
            useMultiSetMap: false,
          },
        },
      });
      history.replace(
        constructRoute(EXPENSE_FIELDS_EDIT, {
          id: ID,
        }),
      );
    } catch {
      Notifier.notification({
        type: "error",
        message: "Edit expense field",
        description: "Failed to update expense field. Please try again.",
      });
    }
  };

  const handleCancel = () => {
    history.replace(Routes.EXPENSE_FIELDS_EDIT);
  };

  const handleSaveComplete = () => {
    Notifier.notification({
      type: "success",
      message: "Edit expense field",
      description: "Expense field updated successfully.",
    });
    history.replace(Routes.EXPENSE_FIELDS_EDIT);
  };

  const handleSaveError = () => {
    Notifier.notification({
      type: "error",
      message: "Update expense field",
      description: "Failed to update expense field. Please try again.",
    });
  };

  if (needPageRefresh) return null;

  return (
    <SkeletonStyled loading={loading} active paragraph={skeletonProps}>
      {showMappingConfigurationTurnOffModal && (
        <MappingConfigurationTurnOffModal
          onClose={() => setShowMappingConfigurationTurnOffModal(false)}
          onOk={() => {
            handleMappingConfigurationClick();
            setShowMappingConfigurationTurnOffModal(false);
          }}
        />
      )}
      <PageTitle
        goBack={() =>
          history.replace(
            constructRoute(EXPENSE_FIELDS_EDIT, {
              id: ID,
            }),
          )
        }
        goBackTitle={name}
        subTitle={
          <>
            Mapping configurations allow you to assign expense field values to incoming expenses
            based on the conditions configured. Expense fields with mapping configurations will be
            hidden on the expenses form. They will show up as a column on export with their assigned
            values.
          </>
        }
      >
        Mapping Configuration
      </PageTitle>
      {useMultiSetMap && (
        <ButtonStyled
          id="mapping-configuration-off-btn"
          key="mapping-configuration-off-btn"
          data-testid="mapping-configuration-off-btn"
          type="quaternary"
          onClick={() => setShowMappingConfigurationTurnOffModal(true)}
          loading={updateLoading}
        >
          <span style={{ color: `${Colors.danger_red}` }}>Turn off mapping configuration</span>
        </ButtonStyled>
      )}
      <DividerStyled />
      <MappingConfigurationForm
        onCancel={handleCancel}
        onSaveError={handleSaveError}
        onSaveComplete={handleSaveComplete}
        expenseField={expenseField}
        isChangeRuleProgress={isChangeRuleProgress}
        history={history}
      />
      <MappingRuleItemsTable {...{ expenseField, setChangeRuleProgress, setNeedPageRefresh }} />
    </SkeletonStyled>
  );
};

ExpenseFieldsMappingConfigurationPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
};

export default ExpenseFieldsMappingConfigurationPage;
