import { useEffect, useMemo, useState } from "react";
import _ from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";
import media from "styled-media-query";

import { Permissions, RoleCode } from "@core/access-checker";
import { Button } from "@core/ui";
import {
  Col,
  Divider,
  Dropdown,
  Empty,
  FooterToolbar,
  Form,
  Heading,
  Icon,
  Inline,
  Button as LegacyButton,
  ListDraggable,
  Menu,
  Row,
  Spin,
} from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useSelectableAndDraggableList from "../../common/useSelectableAndDraggableList";
import { EXPORT_FIELD_UI_TYPES } from "../../utils/constants";
import { useIsUserEntitledTo } from "../../utils/entitlements";
import ColumnLetter from "./ColumnLetter";
import EditableFormField from "./components/EditableFormField";

const FullWidthSection = styled(Row)`
  margin-left: -1.5rem;
  margin-right: -1.5rem;
  margin-bottom: 4rem;
  border-top: 1px solid ${Colors.lunar_gray};

  ${media.lessThan("medium")`
    margin-bottom: 0rem;
  `};
`;

const SpinStyled = styled(Spin)`
  margin-left: 1rem;
`;

const MainSection = styled(Col)`
  height: 100%;
  flex-grow: 1;
  max-height: 100%;
  border-left: 1px solid ${Colors.lunar_gray};
  padding: 1.625rem 2.5rem;
`;

const SubTitle = styled(Heading)`
  padding-bottom: 1.5rem;
  color: ${Colors.monumental};
`;

const ListItemDraggableStyled = styled(ListDraggable.Item)`
  padding-top: 1rem;
  padding-bottom: 1rem;
  padding-left: 0.5rem;
  border-bottom: 1px solid ${Colors.lunar_gray};
  background-color: ${(props) => (props.selected ? Colors.lunar_gray : "")};

  :first-child {
    border-top: 1px solid ${Colors.lunar_gray};
  }

  :hover {
    background-color: ${Colors.bg_gray};
  }
`;

const FooterToolbarStyled = styled(FooterToolbar)`
  ${media.greaterThan("medium")`
    padding-left: 18rem;
  `};
`;

const InlineStyled = styled(Inline)`
  padding-left: 0.5rem;
  align-items: flex-end !important;
`;

const SubTitleInlineStyled = styled(Inline)`
  align-items: flex-start !important;
`;

const MenuStyled = styled(Menu)`
  padding: 1rem 0;
  min-width: 14.125rem;

  .ant-dropdown-menu-item {
    height: 3rem;
    padding: 0.75rem 1rem;
    font-weight: 600;
  }
`;

const IconStyled = styled(Icon)`
  color: ${Colors.monumental};
  margin: 0 0.5rem;
  font-size: 1.25rem;
  cursor: pointer;
  transform: rotate(90deg);
  opacity: ${({ $disabled }) => ($disabled ? 0.3 : 1)};
`;

const MoreActionsButton = styled.button`
  cursor: pointer;
  width: 2.5rem;
  text-align: center;
  border: none;
  background: transparent;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
`;

const HelperText = styled.span`
  color: ${Colors.monumental};
  font-size: 0.75rem;

  > span {
    border-radius: 0.25rem;
    background-color: ${Colors.fog_gray};
    padding: 0.25rem;
  }
`;

const DividerStyled = styled(Divider)`
  display: inline-block !important;
`;

const FieldName = styled.span`
  display: inline-block;
  max-width: 40rem;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
`;

const EditIconStyled = styled(Icon)`
  visibility: hidden;
  cursor: pointer;
`;

const FieldNameWrapper = styled.span`
  cursor: pointer;
  display: inline-flex;
  align-items: center;

  :hover i {
    visibility: visible;
    color: ${Colors.classic_blue};
  }

  :hover span {
    color: ${Colors.classic_blue};
  }
`;

const DecorationInfo = styled.span`
  font-size: 0.75rem;
  font-weight: 700;
  color: ${Colors.monumental};
`;

const getFieldDisplayName = (field) => field?.decorations?.name || field?.name;

const ExportConfigurationForm = ({
  fields,
  formDetails,
  onReorderFields,
  onAddFieldToList,
  onRemoveFieldFromList,
  onRenameField,
  onSaveForm,
  onDiscardChanges,
  isLoading,
  isDraftVersion,
  setModalMoveToIsVisible,
  selectedItemsIds,
  setSelectedItemsIds,
  setColumnToEdit,
  setExpenseIdColumn,
}) => {
  const [lastSelectedItemIndex, setLastSelectedItemIndex] = useState(null);
  const [editableItemId, setEditableItemId] = useState(null);
  const [fieldDecorationChanges, setFieldDecorationChanges] = useState({});
  const [errorOnEdit, setErrorOnEdit] = useState(null);

  const hasAdminAccess = useIsUserEntitledTo({
    roles: [RoleCode.FM],
    permissions: [Permissions.exports.admin],
  });

  const fieldsMap = useMemo(() => _.keyBy(fields, "ID"), [fields]);

  const activeFormFields = useMemo(() => {
    if (!formDetails || !formDetails.fields || !formDetails.fields.length) {
      return [];
    }
    return formDetails.fields;
  }, [formDetails]);

  useEffect(() => {
    _.each(activeFormFields, (field) => {
      const fieldName = fieldsMap[field?.referenceID || field?.ID]?.name;
      if (fieldName) {
        // eslint-disable-next-line no-param-reassign
        field.name = fieldName;
      }
    });
  }, [fieldsMap, activeFormFields]);

  const { orderedList, handleReorder } = useSelectableAndDraggableList(
    fields,
    activeFormFields,
    onReorderFields,
  );

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (selectedItemsIds.length !== 1) return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
      }

      if (e.key === "ArrowDown") {
        const nextItemIndex = orderedList.findIndex((item) => item.ID === selectedItemsIds[0]) + 1;
        if (nextItemIndex >= orderedList.length) return;

        handleReorder({ index: nextItemIndex - 1 }, { index: nextItemIndex });
      } else if (e.key === "ArrowUp") {
        const previousItemIndex =
          orderedList.findIndex((item) => item.ID === selectedItemsIds[0]) - 1;
        if (previousItemIndex < 0) return;

        handleReorder({ index: previousItemIndex + 1 }, { index: previousItemIndex });
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return function cleanup() {
      window.removeEventListener("keydown", handleKeyDown);
    };
  });

  const handleSave = async (e) => {
    e.preventDefault();
    await onSaveForm();
  };

  const handleDragEnd = ({ source, destination }) => {
    handleReorder(source, destination);
  };

  const handleRenameField = async (name, decorations) => {
    const prevName = name?.trim().toLowerCase();
    const newName = fieldDecorationChanges.values?.name?.trim()?.toLowerCase();
    // Allow renaming empty columns to empty names
    if (!newName && decorations?.uiType !== EXPORT_FIELD_UI_TYPES.emptyField) {
      setEditableItemId(null);
      setFieldDecorationChanges({});
      return;
    }
    if (prevName !== newName) {
      await onRenameField(fieldDecorationChanges);
    }
    setEditableItemId(null);
    setFieldDecorationChanges({});
  };

  const handleDuplicateFormField = async ({ ID, ...field }) => {
    const referenceID = fieldsMap[ID]?.ID || null;
    const values = {
      ...field,
      referenceID: field.referenceID || referenceID,
    };
    const newPosition = activeFormFields.findIndex((item) => item.ID === ID) + 1;
    await onAddFieldToList(values, newPosition);
  };

  const getMenu = (item, index, orderedListLength) => (
    <MenuStyled role="menu" aria-label={`Column ${getFieldDisplayName(item)} actions menu`}>
      <Menu.Item
        onClick={() => {
          onRemoveFieldFromList(item);
        }}
        style={{ color: Colors.danger_red }}
        role="menuitem"
        aria-label={`Delete column ${getFieldDisplayName(item)}`}
      >
        Delete column
      </Menu.Item>
      <Menu.Item
        onClick={() => {
          setColumnToEdit(item);
        }}
        role="menuitem"
        aria-label={`Edit column ${getFieldDisplayName(item)}`}
      >
        Edit column
      </Menu.Item>
      <Menu.Item
        onClick={() => {
          if (hasAdminAccess) {
            setEditableItemId(item.ID);
          }
        }}
        role="menuitem"
        aria-label={`Rename column ${getFieldDisplayName(item)}`}
      >
        Rename column
      </Menu.Item>
      <Menu.Item
        onClick={() => {
          handleReorder({ index }, { index: 0 });
        }}
        role="menuitem"
        aria-label={`Send column ${getFieldDisplayName(item)} to top`}
      >
        Send to top
      </Menu.Item>
      <Menu.Item
        onClick={() => {
          handleReorder({ index }, { index: orderedListLength - 1 });
        }}
        role="menuitem"
        aria-label={`Send column ${getFieldDisplayName(item)} to bottom`}
      >
        Send to bottom
      </Menu.Item>
      {fieldsMap[item?.referenceID || item?.ID]?.property === "ID" && (
        <Menu.Item
          onClick={() => {
            setExpenseIdColumn(item);
          }}
          role="menuitem"
          aria-label={`Truncate expense ID for column ${getFieldDisplayName(item)}`}
        >
          Truncate expense ID
        </Menu.Item>
      )}
    </MenuStyled>
  );

  const renderColumnActions = (item, index, orderedListLength) => (
    <>
      <div className="inline-flex gap-2">
        <Button
          disabled={!hasAdminAccess}
          variant="secondary"
          type="button"
          data-testid="duplicate-field-btn"
          onClick={() => handleDuplicateFormField(item)}
          text="Duplicate"
          iconName="Files"
          iconPosition="left"
          color="primary-600"
          aria-label={`Duplicate column ${getFieldDisplayName(item)}`}
        />
        <Button
          disabled={!hasAdminAccess}
          variant="secondary"
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!selectedItemsIds.includes(item.ID)) {
              setSelectedItemsIds([item.ID]);
            }
            setModalMoveToIsVisible(true);
          }}
          text="Move to"
          color="primary-600"
          aria-label={`Move column ${getFieldDisplayName(item)} to specific position`}
        />
      </div>
      <Dropdown
        overlay={getMenu(item, index, orderedListLength)}
        trigger={["click"]}
        disabled={!hasAdminAccess}
      >
        <MoreActionsButton
          type="button"
          aria-label={`More actions for column ${getFieldDisplayName(item)}`}
          aria-haspopup="menu"
          tabIndex={hasAdminAccess ? 0 : -1}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              e.currentTarget.click();
            }
          }}
        >
          <IconStyled type="more" $disabled={!hasAdminAccess} aria-hidden="true" />
        </MoreActionsButton>
      </Dropdown>
    </>
  );

  const renderFieldDescription = (field) => {
    const { decorations, name } = field;
    const decorationName = decorations?.name;
    if (decorations?.uiType === EXPORT_FIELD_UI_TYPES.emptyField) {
      return <DecorationInfo aria-label="Empty column">EMPTY</DecorationInfo>;
    }
    if (decorations?.uiType === EXPORT_FIELD_UI_TYPES.concatenated) {
      return null;
    }
    if (decorations?.subfield || decorations?.property) return null;
    return decorationName && decorationName !== name ? (
      <DecorationInfo aria-label={`Column renamed from ${name} to ${decorationName}`}>
        {`Renamed from ${name}`.toUpperCase()}
      </DecorationInfo>
    ) : null;
  };

  const renderColumnContent = (item, index) => (
    <>
      <ColumnLetter index={index} handleReorder={handleReorder} disabled={!hasAdminAccess} />
      {hasAdminAccess ? (
        <FieldNameWrapper
          onClick={() => setEditableItemId(item.ID)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setEditableItemId(item.ID);
            }
          }}
          aria-label={`Edit column name: ${getFieldDisplayName(item)}`}
        >
          <FieldName>{getFieldDisplayName(item)}</FieldName>
          <EditIconStyled type="edit" aria-hidden="true" />
        </FieldNameWrapper>
      ) : (
        <div className="inline-flex items-center">
          <FieldName>{getFieldDisplayName(item)}</FieldName>
        </div>
      )}
      {renderFieldDescription(item)}
    </>
  );

  const renderHelper = (direction) => {
    const upperCase = direction.charAt(0).toUpperCase() + direction.slice(1);
    return (
      <HelperText aria-label={`Use ${upperCase} arrow key to move field ${direction}`}>
        <span>
          <Icon type={`arrow-${direction}`} aria-hidden="true" /> {upperCase} arrow
        </span>{" "}
        to move field {direction}
      </HelperText>
    );
  };

  const renderMainContent = () => {
    if (orderedList.length === 0) {
      return (
        <Empty
          description="Start building your export configuration by selecting fields to include from the left menu"
          role="status"
          aria-live="polite"
        />
      );
    }

    return (
      <ListDraggable
        onDragEnd={handleDragEnd}
        data-testid="draggable-list"
        aria-label="Export columns list. Use arrow keys to reorder when a column is selected."
      >
        {orderedList.map((item, index) => (
          <Dropdown
            overlay={getMenu(item, index, orderedList.length)}
            trigger={["contextMenu"]}
            disabled={!hasAdminAccess}
            key={item.ID}
          >
            <ListItemDraggableStyled
              isDragDisabled={!hasAdminAccess}
              index={index}
              data-testid="draggable-item"
              onClick={(e) => {
                if (!hasAdminAccess) {
                  return;
                }

                if (
                  !e.ctrlKey &&
                  !e.metaKey &&
                  !e.shiftKey &&
                  selectedItemsIds.includes(item.ID) &&
                  selectedItemsIds.length === 1
                ) {
                  setSelectedItemsIds([]);
                  setLastSelectedItemIndex(null);
                  return;
                }

                if (e.ctrlKey || e.metaKey) {
                  setSelectedItemsIds([...selectedItemsIds, item.ID]);
                } else if (e.shiftKey) {
                  let lowerIndex;
                  let upperIndex;
                  if (index < lastSelectedItemIndex) {
                    lowerIndex = index;
                    upperIndex = lastSelectedItemIndex;
                  } else {
                    lowerIndex = lastSelectedItemIndex;
                    upperIndex = index;
                  }
                  setSelectedItemsIds([
                    ...orderedList.slice(lowerIndex, upperIndex + 1).map((i) => i.ID),
                  ]);
                } else {
                  setSelectedItemsIds([item.ID]);
                }

                setLastSelectedItemIndex(index);
              }}
              selected={selectedItemsIds.includes(item.ID)}
              role="option"
              aria-selected={selectedItemsIds.includes(item.ID)}
              aria-label={`Column ${index + 1}: ${getFieldDisplayName(item)}. ${
                hasAdminAccess
                  ? "Click to select, drag to reorder, right-click for more options"
                  : ""
              }`}
              tabIndex={hasAdminAccess ? 0 : -1}
            >
              {item.ID === editableItemId ? (
                <EditableFormField
                  value={getFieldDisplayName(item)}
                  placeholder="Enter new name"
                  onChange={(decorationChanges) => {
                    setErrorOnEdit(null);
                    setFieldDecorationChanges(decorationChanges);
                  }}
                  onBlur={() => {
                    handleRenameField(getFieldDisplayName(item), item.decorations);
                  }}
                  field={item}
                  onEnterKeyPress={() =>
                    handleRenameField(getFieldDisplayName(item), item.decorations)
                  }
                  isIncorrectValue={errorOnEdit}
                  errorMessage={errorOnEdit}
                  aria-label="Edit column name"
                  aria-invalid={!!errorOnEdit}
                  aria-describedby={errorOnEdit ? "edit-error" : undefined}
                />
              ) : (
                <InlineStyled
                  left={renderColumnContent(item, index)}
                  right={renderColumnActions(item, index, orderedList.length)}
                />
              )}
            </ListItemDraggableStyled>
          </Dropdown>
        ))}
      </ListDraggable>
    );
  };

  const getActions = () => [
    <LegacyButton
      id="cancel-btn"
      key="cancel-btn"
      data-testid="discard-changes"
      type="cancel"
      size="large"
      onClick={onDiscardChanges}
      disabled={isLoading}
      aria-label="Cancel changes"
    >
      Cancel
    </LegacyButton>,
    <LegacyButton
      id="save-export-configuration"
      key="save-export-configuration"
      data-testid="save-export-configuration"
      type="primary"
      size="large"
      htmlType="submit"
      disabled={isLoading}
      aria-label="Save export configuration changes"
    >
      Save changes
    </LegacyButton>,
  ];

  return (
    <Form onSubmit={handleSave} role="form" aria-label="Export configuration form">
      <FullWidthSection type="flex">
        <MainSection>
          <SubTitleInlineStyled
            left={
              <SubTitle as="h6" id="export-columns-title">
                Export Columns
              </SubTitle>
            }
            right={
              <>
                {renderHelper("up")}
                <DividerStyled type="vertical" aria-hidden="true" />
                {renderHelper("down")}
              </>
            }
            rightStyle={{
              paddingRight: "2.5rem",
            }}
          />
          <div role="listbox" aria-labelledby="export-columns-title" aria-multiselectable="true">
            {renderMainContent()}
          </div>
        </MainSection>
      </FullWidthSection>
      <FooterToolbarStyled style={{ visibility: isDraftVersion ? "visible" : "hidden" }}>
        {getActions()}
        {isLoading && <SpinStyled aria-label="Loading" role="status" />}
      </FooterToolbarStyled>
    </Form>
  );
};

ExportConfigurationForm.propTypes = {
  fields: PropTypes.array,
  formDetails: PropTypes.object,
  onReorderFields: PropTypes.func,
  onAddFieldToList: PropTypes.func,
  onRemoveFieldFromList: PropTypes.func,
  onRenameField: PropTypes.func,
  onSaveForm: PropTypes.func,
  onDiscardChanges: PropTypes.func,
  isLoading: PropTypes.bool,
  isDraftVersion: PropTypes.bool,
  setModalMoveToIsVisible: PropTypes.func,
  selectedItemsIds: PropTypes.array,
  setSelectedItemsIds: PropTypes.func,
  setColumnToEdit: PropTypes.func,
  setExpenseIdColumn: PropTypes.func,
};

export default ExportConfigurationForm;
