import { useMemo } from "react";
import _drop from "lodash/drop";
import _take from "lodash/take";
import PropTypes from "prop-types";
import styled, { css } from "styled-components";
import media from "styled-media-query";

import { Button } from "@core/ui";
import { Actions, Checkbox, Col, Empty, Form, Heading, ListDraggable, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useSelectableAndDraggableList from "../../common/useSelectableAndDraggableList";
import FieldBuilder from "../../components/FieldBuilder";
import ExpenseFormHelpLinks from "./ExpenseFormHelpLinks";

export const NON_MOVABLE_FORM_FIELDS = [
  "dateTime",
  "merchant.name",
  "amount",
  "isPersonal",
  "receipt",
];

const LeftSection = styled(Col)`
  height: 100%;
  padding: 0.5rem 1.5rem !important;
`;

const FullWidthSection = styled(Row)`
  margin-left: -1.5rem;
  margin-right: -1.5rem;
  border-top: 1px solid ${Colors.lunar_gray};
`;

const RightSection = styled(Col)`
  height: 100%;
  flex-grow: 1;
  max-height: 100%;
  border-left: 1px solid ${Colors.lunar_gray};
  padding: 1.5rem 5rem 1.5rem 1.5rem !important;
`;

const SubTitle = styled(Heading)`
  color: ${Colors.monumental};
  margin-top: 1.25rem;
  margin-bottom: 1.25rem;
`;

const ActionsWrapper = styled.div`
  padding: 1.5rem 0 0;

  ${media.lessThan("medium")`
    position: fixed;
    bottom: 0;
    right: 0;
    background: ${Colors.white};
    padding: 1.5rem 3%;
    border-top: 1px solid ${Colors.lunar_gray};
    width: 100%;
  `};
`;

const ActionsStyled = styled(Actions)`
  ${media.lessThan("medium")`
    position: relative;
    float: right;
  `};
`;

const WrapHelpLinks = styled.div`
  text-align: right;
`;

const ListItemCss = css`
  padding: 1.5rem 1rem 3.25rem;
  border-bottom: 1px solid ${Colors.lunar_gray};
`;

const ListItemDraggableStyled = styled(ListDraggable.Item)`
  ${ListItemCss};
`;

const NonMovableFieldContainer = styled.div`
  ${ListItemCss};
`;

const WrapCheckbox = styled.div`
  margin: 1.25rem 0;
`;

const containerId = "general-expense-form";

const addAdditionalProps = (field, formDetails) => {
  const isLocked = formDetails?.lockedFields?.includes(field.ID);
  const formField = formDetails?.fields?.find(
    ({ referenceID, ID }) => referenceID === field.ID || ID === field.ID,
  );
  return {
    ...field,
    isLocked,
    formFieldID: formField?.ID,
    isRuleManagementAllowedWhenLocked: formField?.isRuleManagementAllowedWhenLocked,
  };
};

const ExpenseFormForm = ({
  paymentType,
  formDetails,
  fieldList,
  context,
  onReorderFields,
  onAddFieldToList,
  onRemoveFieldFromList,
  onSaveForm,
  onDiscardChanges,
  onMarkFormAsDraft,
  hasMileageSection,
  loading,
  disabled,
}) => {
  const fieldListExtended = useMemo(
    () => fieldList.map((field) => addAdditionalProps(field, formDetails)),
    [fieldList, formDetails],
  );
  const [nonMovableActiveFields, movableActiveFields] = useMemo(() => {
    const initial = [[], []];
    if (!formDetails || !formDetails.fields || !formDetails.fields.length) {
      return initial;
    }

    return formDetails.fields
      .filter((formField) =>
        fieldList.some(
          (fieldItem) =>
            (fieldItem.ID === formField.ID || fieldItem.ID === formField.referenceID) &&
            !fieldItem.isDeleted,
        ),
      )
      .reduce(
        ([nonMovable, movable], field) =>
          NON_MOVABLE_FORM_FIELDS.includes(field.property)
            ? [[...nonMovable, field], movable]
            : [nonMovable, [...movable, field]],
        initial,
      );
  }, [fieldList, formDetails]);

  const mappingFieldsList = useMemo(
    () => fieldList.filter(({ useMultiSetMap }) => useMultiSetMap),
    [fieldList],
  );

  const inactiveFieldList = useMemo(
    () => fieldList.filter(({ isDeleted }) => isDeleted),
    [fieldList],
  );

  const fieldListExtendedForToolbox = useMemo(
    () =>
      fieldListExtended.filter(
        ({ canBeUsedOn, isDeleted, property }) =>
          canBeUsedOn.includes("expenseDetails") &&
          !isDeleted &&
          (hasMileageSection
            ? !["fields.mileage.distance", "fields.mileage.distanceUnits"].includes(property)
            : true),
      ),
    [fieldListExtended, hasMileageSection],
  );

  const allActiveFields = useMemo(
    () => [...nonMovableActiveFields, ...movableActiveFields],
    [nonMovableActiveFields, movableActiveFields],
  );

  const {
    list: toolboxFields,
    orderedList,
    handleReorder,
  } = useSelectableAndDraggableList(fieldListExtendedForToolbox, allActiveFields, onReorderFields);

  // TODO: The methods below will be implemented in another ticket
  const handleSave = (e) => {
    e.preventDefault();
    onSaveForm();
  };

  const handleToggleField = (e, item) => {
    if (e.target.checked) {
      onAddFieldToList(item);
    } else {
      onRemoveFieldFromList(item);
    }
  };

  const renderToolbox = (fields) =>
    fields.map((item) => (
      <WrapCheckbox key={item.ID}>
        <Checkbox
          data-testid="toggle-showing-field"
          checked={item.checked}
          disabled={disabled || item.isLocked}
          onChange={(e) => handleToggleField(e, item)}
        >
          {item.name}
        </Checkbox>
      </WrapCheckbox>
    ));

  const handleDragEnd = ({ source, destination }) => {
    handleReorder(source, destination);
  };

  const renderFieldBuilder = (field) => (
    <FieldBuilder
      {...{
        isGeneral: paymentType === null,
        formID: formDetails.ID,
        createdDateTime: formDetails.createdDateTime,
        data: field,
        containerId,
        fields: fieldListExtended,
        context,
        onMarkFormAsDraft,
        mappingFieldsList,
        inactiveFieldList,
        disabled,
      }}
    />
  );

  const renderFieldBuilders = () => (
    <>
      {_take(orderedList, nonMovableActiveFields.length).map((field) => (
        <NonMovableFieldContainer {...{ key: field.property, "data-testid": "non-draggable-item" }}>
          {renderFieldBuilder(field)}
        </NonMovableFieldContainer>
      ))}
      <ListDraggable {...{ onDragEnd: handleDragEnd, "data-testid": "draggable-list" }}>
        {_drop(orderedList, nonMovableActiveFields.length).map((field, index) => (
          <ListItemDraggableStyled
            key={field.property}
            index={nonMovableActiveFields.length + index}
            data-testid="draggable-item"
            isDragDisabled={disabled}
          >
            {renderFieldBuilder(field)}
          </ListItemDraggableStyled>
        ))}
      </ListDraggable>
    </>
  );

  const getActions = () => [
    <Button
      id="cancel-btn"
      key="cancel-btn"
      data-testid="discard-changes"
      variant="secondary"
      size="large"
      onClick={onDiscardChanges}
      disabled={disabled}
      text="Cancel"
      type="button"
    />,
    <Button
      id="save-expense-form"
      key="save-expense-form"
      data-testid="save-expense-form"
      variant="primary"
      size="large"
      loading={loading}
      disabled={disabled}
      text="Save"
      type="submit"
    />,
  ];

  const renderRightSideContent = () => {
    if (orderedList.length === 0) {
      return (
        <Empty description="Start building your new expense form by selecting fields to include from the left menu" />
      );
    }
    return (
      <>
        {renderFieldBuilders()}
        <ActionsWrapper>
          <ActionsStyled items={getActions()} />
        </ActionsWrapper>
      </>
    );
  };

  const isReimbursableLinkAvailable = !formDetails.formSelectionConditions;

  return (
    <Form id={containerId} onSubmit={handleSave}>
      <FullWidthSection type="flex">
        <LeftSection span={5}>
          <SubTitle as="h6">Expense Fields</SubTitle>
          {renderToolbox(toolboxFields)}
        </LeftSection>
        <RightSection span={19}>
          <WrapHelpLinks>
            <ExpenseFormHelpLinks isReimbursableLinkAvailable={isReimbursableLinkAvailable} />
          </WrapHelpLinks>
          {renderRightSideContent()}
        </RightSection>
      </FullWidthSection>
    </Form>
  );
};

ExpenseFormForm.propTypes = {
  paymentType: PropTypes.string,
  formDetails: PropTypes.object,
  fieldList: PropTypes.array,
  context: PropTypes.object,
  onReorderFields: PropTypes.func,
  onAddFieldToList: PropTypes.func,
  onRemoveFieldFromList: PropTypes.func,
  onSaveForm: PropTypes.func,
  onDiscardChanges: PropTypes.func,
  onMarkFormAsDraft: PropTypes.func,
  hasMileageSection: PropTypes.bool,
  loading: PropTypes.bool,
  disabled: PropTypes.bool,
};

export default ExpenseFormForm;
