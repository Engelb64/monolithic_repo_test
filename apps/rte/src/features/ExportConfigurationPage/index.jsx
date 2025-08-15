import { useEffect, useState } from "react";
import gql from "graphql-tag";
import { debounce, isEmpty } from "lodash";
import { useMutation, useQuery } from "react-apollo";
import styled from "styled-components";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import { Button as LegacyButton, Modal, Notifier, Skeleton } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import withAuthUser from "../../common/core-refactor/withUserAuth";
import ComponentError from "../../components/ComponentError";
import PageTitle from "../../components/PageTitle";
import { EXPENSE_FIELD_FRAGMENT } from "../../services/graphql/fragments";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import {
  DELETE_DRAFT_VERSION,
  DiscardChangesBtn,
  EXPENSE_FORM_FIELD_FRAGMENT,
  REMOVE_FIELD_FROM_FORM,
  SAVE_EXPENSE_FORM,
  UPDATE_DECORATIONS,
} from "../ExpenseFormEditPage";
import AddNewColumnModal from "./AddNewColumnModal";
import EditColumnModal from "./components/EditColumnModal";
import ExportConfigurationForm from "./ExportConfigurationForm";
import MoveToModal from "./MoveToModal";
import skeletonProps from "./skeleton";
import TruncateModal from "./TruncateModal";

export const GET_EXPENSE_FIELDS = gql`
  query expenseFields($sortFields: String, $showDeleted: Boolean, $filter: String) {
    expenseFields(
      sort: $sortFields
      showDeleted: $showDeleted
      filter: $filter
      showCenterManagedFields: true
    ) {
      ...expenseField
    }
  }
  ${EXPENSE_FIELD_FRAGMENT}
`;

export const GET_EXPORT_FORMS = gql`
  query exportForms {
    exportForms(showCenterManagedFields: true) {
      ID
      name
      description
      createdDateTime
      fields {
        ID
        referenceID
        isEnabled
        decorations
        decorations @client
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
    $fieldPosition: Int
  ) {
    addFieldToForm(
      id: $id
      referenceID: $referenceID
      decorations: $decorations
      createdDateTime: $createdDateTime
      fieldPosition: $fieldPosition
    ) {
      ID
      createdDateTime
      fields {
        ...expenseFormField
      }
    }
  }
  ${EXPENSE_FORM_FIELD_FRAGMENT}
`;

export const ADD_FIELDS_TO_FORM = gql`
  mutation addFieldsToForm(
    $id: ID!
    $newFields: [ExportFormField]
    $createdDateTime: String
    $fieldPosition: Int
  ) {
    addFieldsToForm(
      id: $id
      newFields: $newFields
      createdDateTime: $createdDateTime
      fieldPosition: $fieldPosition
    ) {
      ID
      createdDateTime
      fields {
        ...expenseFormField
      }
    }
  }
  ${EXPENSE_FORM_FIELD_FRAGMENT}
`;

const SkeletonStyled = styled(Skeleton)`
  max-width: 37.5rem !important;
  width: 100%;
`;

export const UPDATE_FORM_FIELD_ORDER = gql`
  mutation updateFormFieldOrder($id: ID!, $fieldIDs: [ID!], $createdDateTime: String) {
    updateFormFieldOrder(
      id: $id
      fieldIDs: $fieldIDs
      createdDateTime: $createdDateTime
      showCenterManagedFields: true
    ) {
      ID
      createdDateTime
      fields {
        ID
      }
    }
  }
`;

const ExportConfigurationPage = () => {
  const [selectedItemsIds, setSelectedItemsIds] = useState([]);
  const [modalMoveToIsVisible, setModalMoveToIsVisible] = useState(false);
  const [columnToEdit, setColumnToEdit] = useState(null);
  const [expenseIdColumn, setExpenseIdColumn] = useState(null);
  const [modalChangesIsVisible, setModalChangesIsVisible] = useState(false);
  const [modalAddNewColumnIsVisible, setModalAddNewColumnIsVisible] = useState(false);
  const [modalDeleteColumnIsVisible, setModalDeleteColumnIsVisible] = useState(false);
  const [columnToDelete, setColumnToDelete] = useState(null);
  const [isDraftVersion, setDraftVersion] = useState(false);
  const [isClickOnCancelBtn, setIsClickOnCancelBtn] = useState(false);
  const [expenseFieldsList, setExpenseFieldsList] = useState([]);
  const [exportForm, setExportForm] = useState({});
  const [runningFieldOperations, setRunningFieldOperations] = useState(0);

  const [latestCreatedDateTime, setLatestCreatedDateTime] = useState(null);

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.exports.admin],
  });

  const {
    data: expenseFields,
    loading: loadingExpenseFields,
    error: expenseFieldsError,
  } = useQuery(GET_EXPENSE_FIELDS, {
    fetchPolicy: "cache-and-network",
  });

  const {
    data: exportForms,
    loading: loadingExportForms,
    error: exportFormsError,
    refetch: refetchExportForms,
  } = useQuery(GET_EXPORT_FORMS, {
    notifyOnNetworkStatusChange: true,
    fetchPolicy: "network-only",
  });

  useEffect(() => {
    if (!loadingExpenseFields) {
      const fields = (expenseFields?.expenseFields ?? []).filter(
        ({ isUserDefined, canBeUsedOn = [] }) => canBeUsedOn.includes("export") || isUserDefined,
      );
      setExpenseFieldsList(fields);
    }
  }, [expenseFields, loadingExpenseFields]);

  useEffect(() => {
    if (!loadingExportForms) {
      setExportForm(exportForms?.exportForms?.[0] ?? {});
    }
  }, [exportForms, loadingExportForms]);

  useEffect(() => {
    if (exportForm.createdDateTime && exportForm.createdDateTime !== latestCreatedDateTime)
      setLatestCreatedDateTime(exportForm.createdDateTime);
  }, [exportForm.createdDateTime, latestCreatedDateTime]);

  const [updateFieldOrder] = useMutation(UPDATE_FORM_FIELD_ORDER);
  const [addFieldToForm] = useMutation(ADD_FIELD_TO_FORM);
  const [addFieldsToForm] = useMutation(ADD_FIELDS_TO_FORM);
  const [removeFieldFromForm, { loading: deleteInProgress }] = useMutation(REMOVE_FIELD_FROM_FORM);
  const [updateDecorations] = useMutation(UPDATE_DECORATIONS);
  const [saveForm, { loading: saveLoading }] = useMutation(SAVE_EXPENSE_FORM);
  const [deleteDraftVersion, { loading: rejectLoading }] = useMutation(DELETE_DRAFT_VERSION);

  /**
   * Lodash debounce function doesn't work properly with async functions.
   * So we need to avoid using async/await here.
   */
  const saveFieldOrder = debounce((fieldList) => {
    setRunningFieldOperations((ops) => ops + 1);
    updateFieldOrder({
      variables: {
        id: exportForm.ID,
        fieldIDs: fieldList.map(({ ID }) => ID),
        createdDateTime: latestCreatedDateTime,
      },
    })
      .then(() => {
        setDraftVersion(true);
      })
      .catch(() => {
        Notifier.notification({
          type: "error",
          message: "Update field order",
          description: `Failed to save updated field order. Please try again.`,
        });
      })
      .finally(() => {
        setRunningFieldOperations((ops) => ops - 1);
      });
  }, 500);

  const handleAddingFieldToForm = async (values, position = null) => {
    setRunningFieldOperations((ops) => ops + 1);
    try {
      const variables = {
        id: exportForm.ID,
        createdDateTime: latestCreatedDateTime,
        fieldPosition: position,
        ...values,
      };
      await addFieldToForm({
        variables,
      });
      setDraftVersion(true);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Add field",
        description: "Failed to add field to export form. Please try again.",
      });
    } finally {
      setRunningFieldOperations((ops) => ops - 1);
    }
  };

  const handleAddingFieldsToForm = async (values) => {
    setRunningFieldOperations((ops) => ops + 1);
    try {
      const variables = {
        id: exportForm.ID,
        createdDateTime: latestCreatedDateTime,
        ...values,
      };
      await addFieldsToForm({
        variables,
      });
      setDraftVersion(true);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Add fields",
        description: "Failed to add fields to export form. Please try again.",
      });
    } finally {
      setRunningFieldOperations((ops) => ops - 1);
    }
  };

  const onRemoveFieldFromList = (field) => {
    setModalDeleteColumnIsVisible(true);
    setColumnToDelete(field);
  };

  const handleRemovingFieldFromForm = async (field) => {
    setRunningFieldOperations((ops) => ops + 1);
    try {
      await removeFieldFromForm({
        variables: {
          id: exportForm.ID,
          fieldID: field.ID,
          createdDateTime: latestCreatedDateTime,
        },
      });
      setModalDeleteColumnIsVisible(false);
      setModalChangesIsVisible(false);
      setDraftVersion(true);
    } catch {
      Notifier.notification({
        type: "error",
        message: "Remove field",
        description: `Failed to remove ${
          field?.description ?? "field"
        } from export form. Please try again.`,
      });
    } finally {
      setRunningFieldOperations((ops) => ops - 1);
    }
  };
  const handleFormFieldDecorations = async (fieldDecorationChanges) => {
    try {
      if (!isEmpty(fieldDecorationChanges)) {
        const { fieldID, values } = fieldDecorationChanges;
        await updateDecorations({
          variables: {
            formID: exportForm.ID,
            fieldID,
            createdDateTime: latestCreatedDateTime,
            input: values,
          },
        });
        setDraftVersion(true);
      }
    } catch {
      Notifier.notification({
        type: "error",
        message: `Update ${exportForm.name.toLowerCase()}`,
        description: `Failed to update ${exportForm.name.toLowerCase()} field. Please try again.`,
      });
    }
  };

  const handleSave = async () => {
    try {
      await saveForm({
        variables: {
          id: exportForm.ID,
          createdDateTime: latestCreatedDateTime,
        },
      });
      setDraftVersion(false);
      Notifier.notification({
        type: "success",
        message: "Edit export form",
        description: "Export form updated successfully.",
      });
      setLatestCreatedDateTime(null);
    } catch {
      setModalChangesIsVisible(false);
      Notifier.notification({
        type: "error",
        message: "Edit export form",
        description: `Failed to save export form. Please try again.`,
      });
    }
  };

  const confirmDiscardChanges = async () => {
    try {
      setModalChangesIsVisible(false);
      await deleteDraftVersion({
        variables: {
          id: exportForm.ID,
          createdDateTime: latestCreatedDateTime,
        },
      });
      setDraftVersion(false);
      setModalChangesIsVisible(false);
    } catch (e) {
      console.error(e);
    } finally {
      await refetchExportForms();
    }
  };

  const handleDiscardChanges = async () => {
    if (!isDraftVersion) return;

    setIsClickOnCancelBtn(true);
    setModalChangesIsVisible(true);
  };

  const getDeleteColumnFooter = () => [
    <LegacyButton
      key="cancel-btn"
      onClick={() => setModalDeleteColumnIsVisible(false)}
      type="quaternary"
    >
      Cancel
    </LegacyButton>,
    <LegacyButton
      key="delete-btn"
      type="deny"
      data-testid="delete-button-modal"
      loading={deleteInProgress}
      onClick={() => handleRemovingFieldFromForm(columnToDelete)}
      icon="delete"
    >
      <span>Delete</span>
    </LegacyButton>,
  ];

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
      <LegacyButton
        id="save-and-exit-form"
        key="save-and-exit-form"
        data-testid="save-and-exit-form"
        loading={saveLoading}
        onClick={handleSave}
      >
        Save changes and exit form
      </LegacyButton>,
      <LegacyButton
        id="continue-editing-form"
        key="continue-editing-form"
        data-testid="continue-editing-form"
        type="primary"
        onClick={() => setModalChangesIsVisible(false)}
      >
        Continue editing
      </LegacyButton>,
    ];

    return isClickOnCancelBtn ? [buttons[0], buttons[2]] : buttons;
  };

  if (expenseFieldsError || exportFormsError) return <ComponentError size="large" />;

  return (
    <SkeletonStyled
      loading={loadingExpenseFields || loadingExportForms || rejectLoading || saveLoading}
      active
      paragraph={skeletonProps}
    >
      <PageTitle
        headingAs="h1"
        subTitle={
          <>
            Select the expense field you want to include in the CSV export from the left menu.
            <br />
            Customize export columns by dragging to reorder or adding empty columns.
          </>
        }
        actions={[
          <Button
            id="add-new-column-btn"
            key="add-new-column-btn"
            data-testid="add-new-column-btn"
            variant="primary"
            type="button"
            iconName="Plus"
            iconPosition="left"
            size="large"
            onClick={() => setModalAddNewColumnIsVisible(true)}
            text="Add new column"
            disabled={!hasAdminAccess}
          />,
        ]}
      >
        Export Configuration
      </PageTitle>
      <ExportConfigurationForm
        fields={expenseFieldsList}
        formDetails={exportForm}
        onReorderFields={saveFieldOrder}
        onAddFieldToList={handleAddingFieldToForm}
        onRemoveFieldFromList={onRemoveFieldFromList}
        onRenameField={handleFormFieldDecorations}
        onSaveForm={handleSave}
        onDiscardChanges={handleDiscardChanges}
        isLoading={runningFieldOperations !== 0}
        isDraftVersion={isDraftVersion}
        setModalMoveToIsVisible={setModalMoveToIsVisible}
        selectedItemsIds={selectedItemsIds}
        setSelectedItemsIds={setSelectedItemsIds}
        setColumnToEdit={setColumnToEdit}
        setExpenseIdColumn={setExpenseIdColumn}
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
      <Modal
        visible={modalDeleteColumnIsVisible}
        width="640px"
        title="Are you sure that you want to delete this column?"
        footer={getDeleteColumnFooter()}
      >
        <span style={{ color: Colors.monumental }}>
          The &apos;{columnToDelete?.decorations?.name || columnToDelete?.name}
          &apos; column will be removed from future CSV exports.
        </span>
      </Modal>
      <AddNewColumnModal
        expenseFieldsList={expenseFieldsList}
        setModalAddNewColumnIsVisible={setModalAddNewColumnIsVisible}
        modalAddNewColumnIsVisible={modalAddNewColumnIsVisible}
        handleAddingFieldToForm={handleAddingFieldToForm}
        handleAddingFieldsToForm={handleAddingFieldsToForm}
      />
      <MoveToModal
        expenseFieldsList={exportForm?.fields}
        setModalMoveToIsVisible={setModalMoveToIsVisible}
        modalMoveToIsVisible={modalMoveToIsVisible}
        saveFieldOrder={saveFieldOrder}
        selectedItemsIds={selectedItemsIds}
      />
      <EditColumnModal
        expenseFields={expenseFieldsList}
        setColumnToEdit={setColumnToEdit}
        columnToEdit={columnToEdit}
        isVisible={!!columnToEdit}
        onEditFormField={handleFormFieldDecorations}
      />

      <TruncateModal
        setExpenseIdColumn={setExpenseIdColumn}
        expenseIdColumn={expenseIdColumn}
        isVisible={!!expenseIdColumn}
        onEditFormField={handleFormFieldDecorations}
      />
    </SkeletonStyled>
  );
};

export default withAuthUser(ExportConfigurationPage);
