import { useEffect, useMemo, useState } from "react";
import gql from "graphql-tag";
import { debounce, get, isEmpty } from "lodash";
import PropTypes from "prop-types";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { PaymentType } from "@core/rule-builder";
import { Button, Modal, Notifier, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ComponentError from "../../components/ComponentError";
import PageTitle from "../../components/PageTitle";
import { EXPENSE_FIELD_FRAGMENT } from "../../services/graphql/fragments";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import { EXPENSE_FORMS } from "../../utils/routes";
import ExpenseFormForm, { NON_MOVABLE_FORM_FIELDS } from "./ExpenseFormForm";
import MileageFieldsEditForm from "./MileageFieldsEditForm";
import skeletonProps from "./skeleton";

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

const FormRuleDescription = styled.div`
  color: ${Colors.monumental};
  padding: 1rem 0;
  border-top: 1px solid ${Colors.lunar_gray};
  border-bottom: 1px solid ${Colors.lunar_gray};
  margin-top: 0.5rem;
  margin-bottom: 2.5rem;
`;

export const DiscardChangesBtn = styled(Button)`
  &.ant-btn-danger.ant-btn {
    background-color: ${Colors.white} !important;
    border-color: ${Colors.danger_red} !important;
    color: ${Colors.danger_red} !important;
  }
`;

export const EXPENSE_FORM_FIELD_FRAGMENT = gql`
  fragment expenseFormField on ExpenseFormField {
    ID
    referenceID
    name @client
    property @client
    isRequired
    isVisible
    isEnabled
    rules
    decorations
    decorations @client
    defaultValue @client
    values @client
    connectorID @client
    connectorTypeCode @client
  }
`;

export const EXPENSE_SECTION_FIELD_FRAGMENT = gql`
  fragment sectionField on SectionField {
    ID
    referenceID
    name
    property
    isRequired
    isVisible
    isEnabled
    defaultValue @client
    values @client
    decorations
  }
`;

export const GET_PAGE_CONTEXT = gql`
  query expenseForm($formId: ID!, $injectusers: Boolean) {
    costCenters(archived: false) {
      ID
      name
    }
    expenseTypes {
      ID
      name
    }
    expenseFields {
      ...expenseField
      operators @client
      valuesQuery @client
    }
    expenseForm(id: $formId, injectusers: $injectusers) {
      ID
      name
      description
      lockedFields
      formSelectionConditions
      createdDateTime
      fields {
        ...expenseFormField
        isRuleManagementAllowedWhenLocked
      }
    }
    sections {
      ID
      name
      createdDateTime
      fields {
        ...sectionField
      }
    }
  }
  ${EXPENSE_FORM_FIELD_FRAGMENT}
  ${EXPENSE_FIELD_FRAGMENT}
  ${EXPENSE_SECTION_FIELD_FRAGMENT}
`;

export const UPDATE_DECORATIONS = gql`
  mutation updateFormFieldDecorations(
    $formID: ID!
    $fieldID: ID!
    $createdDateTime: String!
    $input: DecorationsInput!
  ) {
    updateFormFieldDecorations(
      formID: $formID
      fieldID: $fieldID
      createdDateTime: $createdDateTime
      input: $input
    ) {
      ID
      createdDateTime
      fields {
        ID
        decorations
        decorations @client
        defaultValue @client
      }
    }
  }
`;

export const UPDATE_FORM_FIELD_ORDER = gql`
  mutation updateFormFieldOrder($id: ID!, $fieldIDs: [ID!], $createdDateTime: String) {
    updateFormFieldOrder(id: $id, fieldIDs: $fieldIDs, createdDateTime: $createdDateTime) {
      ID
      createdDateTime
      fields {
        ID
      }
    }
  }
`;

export const ADD_FIELD_TO_FORM = gql`
  mutation addFieldToForm(
    $id: ID!
    $referenceID: ID
    $decorations: DecorationsInput
    $createdDateTime: String
  ) {
    addFieldToForm(
      id: $id
      referenceID: $referenceID
      decorations: $decorations
      createdDateTime: $createdDateTime
    ) {
      ID
      createdDateTime
      fields {
        ...expenseFormField
        isRuleManagementAllowedWhenLocked
      }
    }
  }
  ${EXPENSE_FORM_FIELD_FRAGMENT}
`;

export const REMOVE_FIELD_FROM_FORM = gql`
  mutation deleteFieldFromForm($id: ID!, $fieldID: ID!, $createdDateTime: String) {
    deleteFieldFromForm(id: $id, fieldID: $fieldID, createdDateTime: $createdDateTime) {
      ID
      createdDateTime
      fields {
        ID
      }
    }
  }
`;

export const SAVE_EXPENSE_FORM = gql`
  mutation publishDraftForm($id: ID!, $createdDateTime: String) {
    publishDraftForm(id: $id, createdDateTime: $createdDateTime) {
      ID
    }
  }
`;

export const DELETE_DRAFT_VERSION = gql`
  mutation deleteDraftForm($id: ID!) {
    deleteDraftForm(id: $id) {
      ID
    }
  }
`;

const ExpenseFormEditPage = ({ history, match }) => {
  const [modalChangesIsVisible, setModalChangesIsVisible] = useState(false);
  const [isDraftVersion, setDraftVersion] = useState(false);
  const [isClickOnCancelBtn, setIsClickOnCancelBtn] = useState(false);
  const [runningFieldOperations, setRunningFieldOperations] = useState(0);

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.forms.admin],
  });

  // object looks like
  // { 'formOrSectionID': { 'fieldID' : input } }
  const [formOrSectionsFieldsDecorationChanges, setFormOrSectionsFieldsDecorationChanges] =
    useState({});
  const [formOrSectionsCreatedDateTimes, setFormOrSectionsCreatedDateTimes] = useState({});

  const handleGoBack = () => {
    history.push(EXPENSE_FORMS);
  };

  const { data, loading, error } = useQuery(GET_PAGE_CONTEXT, {
    fetchPolicy: "network-only",
    variables: {
      formId: match.params.id,
      injectusers: true,
    },
  });

  const [updateDecorations, { loading: isUpdatingFieldDecorations }] =
    useMutation(UPDATE_DECORATIONS);
  const [updateFieldOrder] = useMutation(UPDATE_FORM_FIELD_ORDER);
  const [addFieldToForm] = useMutation(ADD_FIELD_TO_FORM);
  const [removeFieldFromForm] = useMutation(REMOVE_FIELD_FROM_FORM);
  const [saveForm, { loading: saveLoading }] = useMutation(SAVE_EXPENSE_FORM);
  const [deleteDraftVersion, { loading: rejectLoading }] = useMutation(DELETE_DRAFT_VERSION);

  // TODO: Need to change when this functionality be ready on backend side
  const { expenseForm = {}, expenseFields = [], sections = [], ...context } = data || {};

  const expenseFormID = expenseForm.ID;

  useEffect(() => {
    if (
      expenseForm.createdDateTime &&
      expenseForm.createdDateTime !== formOrSectionsCreatedDateTimes[expenseForm.ID]
    )
      setFormOrSectionsCreatedDateTimes((createdDateTimes) => ({
        ...createdDateTimes,
        [expenseForm.ID]: expenseForm.createdDateTime,
      }));
  }, [expenseForm.createdDateTime, expenseForm.ID, formOrSectionsCreatedDateTimes]);

  const paymentType = useMemo(() => {
    const formSelectionConditions = get(expenseForm, "formSelectionConditions");
    if (!formSelectionConditions) {
      return null;
    }
    const formConditions = formSelectionConditions.map((item) => JSON.parse(item));
    let formCondition = null;
    formConditions.forEach((item) => {
      formCondition = item.conditions.find((cond) => cond.property === "paymentType");
    });

    return formCondition?.value || null;
  }, [expenseForm]);
  const mileageSection = useMemo(() => {
    if (isEmpty(expenseForm)) return null;
    const section = sections.find((sec) => sec.name === "Mileage Details");
    // if mileage form does not have a mileage section, return null
    return expenseForm.fields.some((field) => field.referenceID === section?.ID) ? section : null;
  }, [expenseForm, sections]);

  const saveFieldOrder = debounce(async (fieldList) => {
    try {
      setRunningFieldOperations((ops) => ops + 1);
      await updateFieldOrder({
        variables: {
          id: expenseFormID,
          fieldIDs: fieldList
            .filter(({ property }) => !NON_MOVABLE_FORM_FIELDS.includes(property))
            .map(({ ID }) => ID),
          createdDateTime: formOrSectionsCreatedDateTimes[expenseFormID],
        },
      });
      setDraftVersion(true);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Update field order",
        description: "Failed to save updated field order. Please try again.",
      });
    } finally {
      setRunningFieldOperations((ops) => ops - 1);
    }
  }, 500);

  const storeFormOrSectionsFieldsDecorationsChanges = (
    formOrSectionID,
    createdDateTime,
    fieldID,
    fieldDecorations,
  ) => {
    setFormOrSectionsFieldsDecorationChanges({
      ...formOrSectionsFieldsDecorationChanges,
      [formOrSectionID]: {
        ...formOrSectionsFieldsDecorationChanges[formOrSectionID],
        [fieldID]: fieldDecorations,
      },
    });
    setFormOrSectionsCreatedDateTimes({
      ...formOrSectionsCreatedDateTimes,
      [formOrSectionID]: createdDateTime,
    });
  };

  const handleFormFieldDecorations = async (
    formOrSectionID,
    formOrSectionFieldsDecorationChanges,
  ) => {
    let formOrSectionLatestCreatedDateTime = formOrSectionsCreatedDateTimes[formOrSectionID];
    try {
      if (!isEmpty(formOrSectionFieldsDecorationChanges)) {
        const fieldsIDs = Object.keys(formOrSectionFieldsDecorationChanges);

        for (const fieldID of fieldsIDs) {
          const values = formOrSectionFieldsDecorationChanges[fieldID];
          if (!isEmpty(values)) {
            const { data: result } = await updateDecorations({
              variables: {
                formID: formOrSectionID,
                fieldID,
                createdDateTime: formOrSectionLatestCreatedDateTime,
                input: values,
              },
            });
            const createdDateTime = get(result, ["updateFormFieldDecorations", "createdDateTime"]);
            if (!isEmpty(createdDateTime)) {
              formOrSectionLatestCreatedDateTime = createdDateTime;
            }
          }
        }
      }
    } catch {
      Notifier.notification({
        type: "error",
        message: `Update ${expenseForm.name.toLowerCase()}`,
        description: `Failed to update ${expenseForm.name.toLowerCase()} field. Please try again.`,
      });
    }

    return { formOrSectionLatestCreatedDateTime };
  };

  const handleAddingFieldToForm = async (field) => {
    try {
      setRunningFieldOperations((ops) => ops + 1);
      await addFieldToForm({
        variables: {
          id: expenseFormID,
          referenceID: field.ID,
          createdDateTime: formOrSectionsCreatedDateTimes[expenseFormID],
        },
      });
      setDraftVersion(true);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Add field",
        description: `Failed to add ${field.description} to expense form. Please try again.`,
      });
    } finally {
      setRunningFieldOperations((ops) => ops - 1);
    }
  };

  const handleRemovingFieldFromForm = async (field) => {
    try {
      setRunningFieldOperations((ops) => ops + 1);
      await removeFieldFromForm({
        variables: {
          id: expenseFormID,
          fieldID: field.formFieldID || field.ID,
          createdDateTime: formOrSectionsCreatedDateTimes[expenseFormID],
        },
      });
      setModalChangesIsVisible(false);
      setDraftVersion(true);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Remove field",
        description: `Failed to remove ${field.description} from expense form. Please try again.`,
      });
    } finally {
      setRunningFieldOperations((ops) => ops - 1);
    }
  };

  const handleSaveAndExit = async () => {
    try {
      if (!isEmpty(formOrSectionsFieldsDecorationChanges)) {
        const formAndSectionsIDs = Object.keys(formOrSectionsFieldsDecorationChanges);

        for (const formOrSectionID of formAndSectionsIDs) {
          const { formOrSectionLatestCreatedDateTime } = await handleFormFieldDecorations(
            formOrSectionID,
            formOrSectionsFieldsDecorationChanges[formOrSectionID],
          );

          await saveForm({
            variables: {
              id: formOrSectionID,
              createdDateTime: formOrSectionLatestCreatedDateTime,
            },
          });
        }
      }
      if (isDraftVersion) {
        await saveForm({
          variables: {
            id: expenseFormID,
            createdDateTime: formOrSectionsCreatedDateTimes[expenseFormID],
          },
        });
      }
      Notifier.notification({
        type: "success",
        message: "Edit expense form",
        description: "Expense form updated successfully.",
      });
      setFormOrSectionsFieldsDecorationChanges({});
      setFormOrSectionsCreatedDateTimes({});
      handleGoBack();
    } catch {
      setModalChangesIsVisible(false);
      Notifier.notification({
        type: "error",
        message: "Edit expense form",
        description: `Failed to save expense form. Please try again.`,
      });
    }
  };

  const confirmDiscardChanges = async () => {
    try {
      await deleteDraftVersion({
        variables: {
          id: expenseFormID,
          createdDateTime: formOrSectionsCreatedDateTimes[expenseFormID],
        },
      });
      setDraftVersion(false);
      setModalChangesIsVisible(false);
    } catch (e) {
      console.error(e);
    } finally {
      handleGoBack();
    }
  };

  const handleDiscardChanges = async (isCancelBtn = true) => {
    if (isDraftVersion) {
      setIsClickOnCancelBtn(isCancelBtn);
      setModalChangesIsVisible(true);
    } else {
      handleGoBack();
    }
  };

  const getDiscardChangesFooter = () => {
    const buttons = [
      <DiscardChangesBtn
        ghost
        id="confirm-discard-changes-btn"
        key="discard-changes-btn"
        data-testid="confirm-discard-changes-btn"
        type="danger"
        onClick={confirmDiscardChanges}
      >
        Discard changes
      </DiscardChangesBtn>,
      <Button
        id="save-and-exit-form"
        key="save-and-exit-form"
        data-testid="save-and-exit-form"
        loading={saveLoading || isUpdatingFieldDecorations}
        onClick={handleSaveAndExit}
      >
        Save changes and exit form
      </Button>,
      <Button
        id="continue-editing-form"
        key="continue-editing-form"
        data-testid="continue-editing-form"
        type="primary"
        onClick={() => setModalChangesIsVisible(false)}
      >
        Continue editing
      </Button>,
    ];

    return isClickOnCancelBtn ? [buttons[0], buttons[2]] : buttons;
  };

  if (error) return <ComponentError size="large" />;

  return (
    <SkeletonStyled
      loading={loading || saveLoading || rejectLoading}
      active
      paragraph={skeletonProps}
    >
      <PageTitle goBack={() => handleDiscardChanges(false)} goBackTitle="Expense forms">
        {expenseForm?.name}
      </PageTitle>
      {paymentType === PaymentType.Mileage && (
        <MileageFieldsEditForm
          formFields={expenseForm.fields}
          mileageSection={mileageSection}
          onChange={(...params) => {
            storeFormOrSectionsFieldsDecorationsChanges(
              mileageSection ? mileageSection.ID : expenseFormID,
              mileageSection
                ? mileageSection.createdDateTime
                : formOrSectionsCreatedDateTimes[expenseFormID],
              ...params,
            );
            setDraftVersion(true);
          }}
          disabled={!hasAdminAccess}
        />
      )}
      Form rule
      <FormRuleDescription>{expenseForm?.description}.</FormRuleDescription>
      <ExpenseFormForm
        paymentType={paymentType}
        fieldList={expenseFields}
        formDetails={expenseForm}
        context={context}
        onReorderFields={saveFieldOrder}
        onAddFieldToList={handleAddingFieldToForm}
        onRemoveFieldFromList={handleRemovingFieldFromForm}
        onSaveForm={handleSaveAndExit}
        onDiscardChanges={handleDiscardChanges}
        onMarkFormAsDraft={() => setDraftVersion(true)}
        hasMileageSection={!!mileageSection}
        loading={runningFieldOperations !== 0}
        disabled={!hasAdminAccess}
      />
      <Modal
        visible={modalChangesIsVisible}
        width={isClickOnCancelBtn ? "540px" : "640px"}
        title="Unsaved changes"
        footer={getDiscardChangesFooter()}
      >
        You have unsaved changes made to this page which will be lost if you navigate away. Would
        you like to continue editing?
      </Modal>
    </SkeletonStyled>
  );
};

ExpenseFormEditPage.propTypes = {
  history: PropTypes.object,
  match: PropTypes.object,
};

export default ExpenseFormEditPage;
