import { useEffect, useState } from "react";
import { find, get } from "lodash";
import PropTypes from "prop-types";
import { useMediaQuery } from "react-responsive";
import styled from "styled-components";
import media from "styled-media-query";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@core/ui";
import { Button, Form, Heading, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { styleConstructor } from "@core/ui-legacy/utils";

import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import { DEFAULT_OPTION_KYE } from "../../utils/constants";
import DataSelector from "../DataSelector";
import SimpleButton from "../SimpleButton";

const { Field } = Form;
const { MOBILE } = MQBreakPoints;

const Wrapper = styled.div`
  margin: 1.5rem 0;
`;

const ActionsWrapper = styled.div`
  ${media.lessThan("medium")`
    width: 100%;
  `};
`;

const FieldWrapper = styled.div`
  display: inline-block;
  ${({ styling = {} }) => styleConstructor(styling)};
`;

const ActionElementWrapper = styled.div`
  display: flex;
  margin-top: 1rem;
  margin-left: 3.275rem;
  ${media.lessThan("medium")`
    display: block;
  `};
  ${({ styling = {} }) => styleConstructor(styling)};
`;

const AddButton = styled(Button)`
  ${media.lessThan("medium")`
    width: 100%;
  `};
`;

const RemoveButtonMobile = styled(Button)`
  width: 100%;
`;

const RemoveButton = styled(SimpleButton)`
  display: inline-block;
  margin-left: 1rem;
  height: 2.25rem !important;
`;

const RemoveIcon = styled(Icon)`
  color: ${Colors.monumental} !important;
`;

const Relation = styled.div`
  display: inline-block;
  width: 3.275rem;
  text-transform: uppercase;
  color: ${Colors.monumental};
  line-height: 2.25rem;

  ${media.lessThan("medium")`
    display: block;
    width: 100%;
    margin: 1rem 0;
    text-align: center;
    line-height: unset;
  `};
`;

const HelpTooltipButton = styled.button`
  background: none;
  border: none;
  padding: 0;
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
  color: ${Colors.monumental};
  margin-left: 0.25rem;
`;

const TooltipContentStyled = styled(TooltipContent)`
  font-size: 12px;
  min-width: 200px;
  max-width: 300px;
`;

const TooltipText = styled.p`
  margin: 0;
`;

const revalidateActions = (form, rule) => {
  const fieldNames = Object.keys(form.getFieldsValue()).filter(
    (key) => key.startsWith("ruleAction") && key !== rule.field && !form.isFieldValidating(key),
  );
  return form.validateFields(fieldNames);
};

const ActionBuilder = ({
  containerId,
  defaultValueLabel,
  initialValue,
  form,
  items,
  onUpsert,
  onRemove,
  canAdd,
  canRemove,
  canEdit,
  shouldInitAction,
  hideAddButton,
  actionList,
  onSetRuleType,
  onValidateAction,
  onGetUsersOptions,
  onSortValueOptions,
  actionParams: { field, fieldLabel, tooltipContent, valuesParams, valuesQuery, actionLabel },
}) => {
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const isMobile = useMediaQuery({
    query: MOBILE.query,
  });

  const getAction = (action, ID, updatedItemFragment) => {
    let newAction = {};
    if (!action) {
      newAction = {
        field,
        fieldLabel,
        value: null,
        valueLabel: defaultValueLabel,
      };
    }
    if (updatedItemFragment) {
      newAction = { ...newAction, ...updatedItemFragment };
    }
    if (ID) newAction.ID = ID;
    return newAction;
  };

  const handleUpsertAction = (action) => {
    if (action) {
      onUpsert(action);
    } else {
      const newAction = getAction();
      onUpsert(newAction);
    }
  };

  const handleFormChange = (ID, val, label) => {
    const item = find(items, { ID });
    // Init new item object with updated properties
    const fragment = {
      ...item,
      value: val,
      valueLabel: label,
    };
    const updatedAction = getAction(null, ID, fragment);
    handleUpsertAction(updatedAction);
  };

  useEffect(
    () => {
      if (shouldInitAction) handleUpsertAction();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shouldInitAction],
  );

  const renderDropdownField = (options, element, description, text) => (
    <Field
      as={DataSelector}
      options={options}
      item={{ form, text }}
      element={{
        allowClear: false,
        size: "large",
        placeholder: description ? `${description} selection …` : undefined,
        ...element,
        parentId: containerId,
      }}
    />
  );

  const renderActionList = () => {
    const options = {
      id: "action-list",
      initialValue,
      rules: [
        {
          validator: (_, val, cb) => onValidateAction(_, val, cb, null, "list"),
        },
      ],
      onChange: (value) => {
        if (value) {
          onSetRuleType(value.key);
        }
      }, // TODO Future functionality
    };
    const element = {
      "data-testid": "rule-action-dropdown",
      labelInValue: true,
      disabled: !canEdit,
      optionValue: "label",
      optionKey: "key",
      children: actionList,
      "aria-labelledby": "rule-then-text",
    };
    return (
      <>
        <ActionElementWrapper
          styling={
            isMobile
              ? {
                  display: "inline-block",
                  maxWidth: "78%",
                  margin: "0 0.5rem",
                }
              : {
                  display: "inline-block",
                  maxWidth: "20rem",
                  margin: "0 0.75rem",
                }
          }
        >
          {renderDropdownField(options, element, null)}
        </ActionElementWrapper>
        {!!tooltipContent && (
          <TooltipProvider delayDuration={300}>
            <Tooltip open={tooltipOpen} onOpenChange={setTooltipOpen}>
              <TooltipTrigger asChild>
                <HelpTooltipButton
                  type="button"
                  aria-label="Information about rule action"
                  data-testid="rule-action-help-message"
                  onMouseEnter={() => setTooltipOpen(true)}
                  onMouseLeave={() => setTooltipOpen(false)}
                  onFocus={() => setTooltipOpen(true)}
                  onBlur={() => setTooltipOpen(false)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setTooltipOpen(!tooltipOpen);
                    } else if (e.key === "Escape") {
                      setTooltipOpen(false);
                    }
                  }}
                >
                  <Icon type="question-circle" />
                </HelpTooltipButton>
              </TooltipTrigger>
              <TooltipContentStyled
                side="top"
                align="start"
                sideOffset={5}
                // eslint-disable-next-line unicorn/prefer-query-selector
                container={containerId ? document.getElementById(containerId) : undefined}
              >
                <TooltipText>{tooltipContent}</TooltipText>
              </TooltipContentStyled>
            </Tooltip>
          </TooltipProvider>
        )}
      </>
    );
  };

  const renderHeading = () => (
    <Heading as="h5" id="rule-then-label">
      <span id="rule-then-text">Then</span> {renderActionList()}
    </Heading>
  );

  const renderRemove = (action) => {
    if (!canRemove) return null;
    const { ID } = action;
    return isMobile ? (
      <RemoveButtonMobile id={`remove-action-${ID}-btn`} icon="close" onClick={() => onRemove(ID)}>
        Remove {actionLabel}
      </RemoveButtonMobile>
    ) : (
      <RemoveButton id={`remove-action-${ID}-btn`} onClick={() => onRemove(ID)}>
        <RemoveIcon type="close" />
      </RemoveButton>
    );
  };

  const renderOptionsList = (action, property = "action") => {
    const { ID, value, valueLabel } = action;
    const options = {
      id: `${ID}-action`,
      validateTrigger: "onChange",
      initialValue: value
        ? {
            [valuesQuery.optionKey || DEFAULT_OPTION_KYE]: value,
            [valuesQuery.optionValue]: valueLabel,
          }
        : null,
      rules: [
        {
          validator: (rule, val, cb) => {
            onValidateAction(rule, val, cb, action, property).then(() =>
              // re-validate the rest of the actions
              revalidateActions(form, rule),
            );
          },
        },
      ],
      onChange: (val, e) => {
        const label = get(e, "props.title");
        handleFormChange(ID, val, label);
      },
    };
    const element = {
      ...valuesQuery,
      ...valuesParams,
      sort: onSortValueOptions
        ? (vals) =>
            onSortValueOptions(vals, [
              "sticky",
              (v) => `${v[valuesQuery.optionValue]}`.toLowerCase(),
            ])
        : undefined,
      getOptions: onGetUsersOptions,
    };
    return (
      <FieldWrapper
        styling={
          isMobile
            ? {
                width: "100%",
                display: "block",
              }
            : { width: "100%", maxWidth: "16rem" }
        }
      >
        {renderDropdownField(options, element, fieldLabel, valueLabel)}
      </FieldWrapper>
    );
  };

  const renderRelation = (idx) => {
    // TODO Add drag/sort handle icon when story implemented (use props to enable)
    if (idx === 0) return null;
    return <Relation>{null}</Relation>;
  };

  const renderAction = (action, idx) => {
    const { ID } = action;
    return (
      <ActionElementWrapper
        key={ID}
        styling={
          idx > 0 || isMobile
            ? { marginLeft: "unset", marginTop: isMobile ? "1rem" : "unset" }
            : { marginTop: idx === 0 ? 0 : "inherit" }
        }
      >
        {renderRelation(idx)}
        {renderOptionsList(action)}
        {renderRemove(action)}
      </ActionElementWrapper>
    );
  };

  return (
    <Wrapper>
      {renderHeading()}
      {items.map(renderAction)}
      {!hideAddButton && (
        <ActionElementWrapper styling={isMobile ? { marginLeft: "unset", marginTop: "2rem" } : {}}>
          <ActionsWrapper>
            <AddButton
              id="add-new-action-btn"
              icon="plus"
              disabled={!canAdd}
              onClick={() => handleUpsertAction()}
            >
              Add {actionLabel}
            </AddButton>
          </ActionsWrapper>
        </ActionElementWrapper>
      )}
    </Wrapper>
  );
};

ActionBuilder.defaultProps = {
  defaultValueLabel: null,
  canAdd: true,
  canRemove: true,
  canEdit: true,
  shouldInitAction: true,
  actionParams: {
    valuesParams: null,
    valuesQuery: null,
    field: null,
    fieldLabel: null,
    actionLabel: "action",
    tooltipContent: null,
  },
};

ActionBuilder.propTypes = {
  containerId: PropTypes.string,
  defaultValueLabel: PropTypes.string,
  initialValue: PropTypes.shape({
    key: PropTypes.string,
    label: PropTypes.string,
  }),
  form: PropTypes.object,
  items: PropTypes.array,
  canAdd: PropTypes.bool,
  canRemove: PropTypes.bool,
  canEdit: PropTypes.bool,
  shouldInitAction: PropTypes.bool,
  hideAddButton: PropTypes.bool,
  onSetRuleType: PropTypes.func,
  onUpsert: PropTypes.func,
  onRemove: PropTypes.func,
  onValidateAction: PropTypes.func,
  onGetUsersOptions: PropTypes.func,
  onSortValueOptions: PropTypes.func,
  actionList: PropTypes.arrayOf(
    PropTypes.shape({
      key: PropTypes.string,
      label: PropTypes.string,
    }),
  ),
  actionParams: PropTypes.shape({
    valuesParams: PropTypes.object,
    valuesQuery: PropTypes.object,
    field: PropTypes.string,
    fieldLabel: PropTypes.string,
    actionLabel: PropTypes.string,
    tooltipContent: PropTypes.string,
  }),
};

export default ActionBuilder;
