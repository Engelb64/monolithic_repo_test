import { createRef, PureComponent } from "react";
import { isString } from "lodash";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { Actions, Button, Form, Icon, Notifier } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ReadOnlyField from "../ReadOnlyField";
import SimpleButton from "../SimpleButton";

const Wrapper = styled.div`
  max-width: ${({ width }) => width};
  min-height: 3.875rem;
  width: 100%;

  label {
    font-size: 0.75rem !important;
    font-weight: ${(props) => props.fontWeight} !important;
  }

  div {
    font-size: 1rem !important;
  }
`;

const FormField = styled.div`
  position: relative;
`;

const FormStyled = styled(Form)`
  display: flex;
  flex-direction: column;

  .edit-field-actions-container {
    position: inherit !important;
  }

  .ant-form-item {
    width: ${({ width }) => width};
    line-height: 1.125rem !important;
    margin-top: 0.5rem;
    margin-bottom: 0 !important;
    text-align: left !important;
  }

  .ant-form-item-label {
    line-height: 1rem !important;
    margin-bottom: 0.25rem;

    label {
      line-height: 1rem !important;
      letter-spacing: normal !important;
    }

    .ant-form-item-required::before {
      content: none !important;
    }

    .ant-form-item-required::after {
      margin-left: 0.125rem;
      margin-right: 0 !important;
      content: "*" !important;
      font-size: 1rem;
    }
  }

  .ant-form-item-control {
    line-height: 1 !important;
  }
`;

const Field = styled(SimpleButton)`
  position: relative;
  padding: 0.25rem 0.5rem;
  margin: 0 -0.5rem;
  border: 1px solid transparent;
  width: 100%;
  max-width: 21.875rem;

  :hover {
    border: 1px solid ${Colors.placeholder_gray};
  }
`;

const ReadOnlyFieldStyled = styled(ReadOnlyField)`
  margin: 0;
`;

const IconStyled = styled(Icon)`
  position: absolute;
  right: 0.5rem;
  top: 0.5rem;
  color: ${Colors.placeholder_gray};
  opacity: 0;
  ${Field}:hover & {
    opacity: 1;
  }
`;

const ActionsWrapper = styled.div`
  position: absolute;
  margin-top: 4px;
  right: 0;
  bottom: -1.875rem;
  z-index: 1;
`;

const ActionsStyled = styled(Actions)`
  justify-content: flex-end;

  li {
    padding: 0;
  }

  li:first-child {
    padding-right: 0.5rem !important;
  }
`;

const ButtonStyled = styled(Button)`
  padding: 0 0.5rem !important;

  &.ant-btn-loading {
    padding-left: 1.25rem !important;
  }
`;

const AddBtn = styled.span`
  color: ${Colors.link_blue};
`;

const NoValueLabel = styled.label`
  color: ${Colors.monumental};
`;

class EditableField extends PureComponent {
  root = createRef();

  isSavingValue = false;

  constructor(props) {
    super(props);
    const { defaultEditState } = props;
    this.state = {
      // state that toggles when Field > ReadOnlyFieldStyled is clicked
      editing: defaultEditState,
      // state that toggles after API calls that's triggered from this specific field
      isLoading: false,
    };
  }

  componentDidMount() {
    const { canEdit, readButton } = this.props;
    if (canEdit && !readButton) document.addEventListener("mousedown", this.handleClickOutside);
  }

  componentWillUnmount() {
    document.removeEventListener("mousedown", this.handleClickOutside);
  }

  setEditMode = (editing) => {
    this.setState((prevState) => ({ ...prevState, editing }));
  };

  handleClickOutside = (e) => {
    const { editing } = this.state;
    if (
      this.root &&
      this.root.current &&
      !this.root.current.contains(e.target) &&
      !(
        typeof e.target.className.indexOf === "function" &&
        e.target.className.indexOf("dropdown") > 0
      ) &&
      editing &&
      !this.isSavingValue
    ) {
      this.setEditMode(false);
    }
  };

  handleCancel = () => {
    const { form } = this.props;
    form.resetFields();
    this.setEditMode(false);
  };

  handleSubmit = (evt, mutate, optimisticResponse, onChangeValue) => {
    if (evt) evt.preventDefault();
    const {
      form,
      options: { id },
      notifyOnError,
      onSaving,
      mutation: { getVariables },
      canBeEmptyStr,
    } = this.props;
    form.validateFields((err, values) => {
      if (err) {
        return;
      }
      values = onChangeValue || values;
      if (isString(values[id])) {
        // trimming only white spaces from the left and right (not trimming \n)
        values[id] = values[id].replace(/(?:^ +| +$)/g, "");
      }
      // Converting to null if empty string
      if (values[id] === "" && !canBeEmptyStr) {
        values[id] = null;
      }
      if (getVariables) {
        values = getVariables(values);
      }
      if (onSaving) onSaving(true);
      this.setState((prevState) => ({ ...prevState, isLoading: true }));

      mutate({
        variables: { ...values },
        optimisticResponse: optimisticResponse && optimisticResponse(values),
      })
        .catch(() => {
          if (onSaving) onSaving(false);
          if (notifyOnError) {
            Notifier.notification({
              type: "error",
              ...notifyOnError,
            });
          }
        })
        .finally(() => {
          this.setState((prevState) => ({
            ...prevState,
            isLoading: false,
          }));
        });
    });
  };

  renderActions = (loading) => {
    const {
      submitBtnText,
      cancelBtnText,
      options: { id },
    } = this.props;
    return [
      <ButtonStyled
        id={`${id}-cancel-edit-btn`}
        key={`${id}-cancel-edit-btn`}
        type="cancel"
        onClick={this.handleCancel}
      >
        {cancelBtnText}
      </ButtonStyled>,
      <ButtonStyled
        id={`${id}-save-edit-btn`}
        key={`${id}-save-edit-btn`}
        htmlType="submit"
        loading={loading}
      >
        {submitBtnText}
      </ButtonStyled>,
    ];
  };

  renderInput = (formProps, showSaveCancel) => {
    const { saveOnChange, width } = this.props;
    const {
      // width,
      element,
      item,
      options,
      form,
      onSaving,
      saving,
      mutation: { gql, update, refetchQueries, optimisticResponse },
      ...restFormProps
    } = formProps;
    const { as, ...restElementProps } = element;
    item.form = form;
    return (
      <FormField>
        <Mutation
          mutation={gql}
          update={update}
          refetchQueries={refetchQueries}
          // optimisticResponse={
          //   optimisticResponse && optimisticResponse(form.getFieldsValue())
          // }
          onCompleted={() => {
            if (onSaving) onSaving(false);
            this.setEditMode(false);
          }}
        >
          {(mutate, { loading }) => {
            this.isSavingValue = loading;
            return (
              <FormStyled width={width} onSubmit={(e) => this.handleSubmit(e, mutate)}>
                <Form.Field
                  as={as}
                  element={restElementProps}
                  item={item}
                  options={{
                    ...options,
                    onChange: (value) => {
                      if (saveOnChange)
                        this.handleSubmit(null, mutate, optimisticResponse, {
                          [options.id]: value,
                        });
                    },
                  }}
                  {...restFormProps}
                />
                {showSaveCancel && (
                  <ActionsWrapper className="edit-field-actions-container">
                    <ActionsStyled items={this.renderActions(loading)} />
                  </ActionsWrapper>
                )}
              </FormStyled>
            );
          }}
        </Mutation>
      </FormField>
    );
  };

  render() {
    const {
      className,
      overline: { label, text, required },
      readButton,
      canEdit,
      noValuePlaceholder,
      saveOnChange,
      saving,
      width,
      notifyOnError,
      submitBtnText,
      cancelBtnText,
      defaultEditState,
      forceShowActions,
      canBeEmptyStr,
      ...formProps
    } = this.props;
    const { editing, isLoading } = this.state;
    const t = text || <AddBtn>Add new</AddBtn>;
    const { form } = formProps;
    const showSaveCancel = !saveOnChange && (form.isFieldsTouched() || forceShowActions);

    if (!canEdit && !isLoading) {
      return (
        <ReadOnlyField
          required={required}
          label={label}
          text={text || <NoValueLabel>{noValuePlaceholder}</NoValueLabel>}
        />
      );
    }
    if (readButton) {
      const { button: CustomButton, title, ...otherReadBtnProps } = readButton;
      return (
        <Wrapper ref={this.root} className={className} width={width}>
          {editing && this.renderInput(formProps, showSaveCancel)}
          {!editing && (
            <CustomButton onClick={() => this.setEditMode(true)} {...otherReadBtnProps}>
              {title}
            </CustomButton>
          )}
        </Wrapper>
      );
    }

    return (
      <Wrapper ref={this.root} className={className} width={width} fontWeight={600}>
        {(editing || isLoading) && this.renderInput(formProps, showSaveCancel)}
        {/* splits will have different logic on canEdit, which is dependent on the state "saving" */}
        {!editing && canEdit && (
          <Field onClick={() => this.setEditMode(true)}>
            <IconStyled type="edit" />
            <ReadOnlyFieldStyled label={label} text={t} required={required} />
          </Field>
        )}
      </Wrapper>
    );
  }
}

EditableField.propTypes = {
  className: PropTypes.string,
  width: PropTypes.string,
  overline: PropTypes.shape({
    label: PropTypes.string,
    text: PropTypes.any,
    required: PropTypes.bool,
  }),
  options: PropTypes.object,
  form: PropTypes.object,
  onSubmit: PropTypes.func,
  onSaving: PropTypes.func,
  canEdit: PropTypes.bool,
  mutation: PropTypes.object,
  notifyOnError: PropTypes.object,
  submitBtnText: PropTypes.string,
  cancelBtnText: PropTypes.string,
  readButton: PropTypes.shape({
    button: PropTypes.elementType,
    title: PropTypes.string,
  }),
  canBeEmptyStr: PropTypes.bool,
  forceShowActions: PropTypes.bool,
  noValuePlaceholder: PropTypes.string,
  saveOnChange: PropTypes.bool,
  saving: PropTypes.bool,
  defaultEditState: PropTypes.bool,
};

EditableField.defaultProps = {
  width: "21.875rem",
  notifyOnError: null,
  overline: {
    label: "",
    text: "",
    required: false,
  },
  submitBtnText: "Save",
  cancelBtnText: "Cancel",
  saveOnChange: true,
  defaultEditState: false,
  saving: false,
  canBeEmptyStr: false,
};

export default Form.create({})(EditableField);
