import { useRef } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Button, Input } from "@core/ui-legacy";

import { ADD_COMMENT_TO_EXPENSE } from "../../services/graphql/mutations";
import { GET_EXPENSE_EVENTS } from "../../services/graphql/queries";
import EditableField from "../EditableField";

const { TextArea } = Input;

const EditableFieldStyled = styled(EditableField)`
  min-height: auto !important;

  .edit-field-actions-container {
    box-shadow: none;
    position: relative;
    padding-right: 0 !important;
  }
`;

const CommentField = ({ data: { ID, delegateOf }, disabled }) => {
  const getVariables = (values) => {
    const { comment } = values;
    const commentInput = { id: ID, comment };
    if (delegateOf) commentInput.delegateOf = delegateOf;

    return commentInput;
  };

  const wrapperFieldRef = useRef(null);

  return (
    <div ref={wrapperFieldRef}>
      <EditableFieldStyled
        mutation={{
          gql: ADD_COMMENT_TO_EXPENSE,
          refetchQueries: [{ query: GET_EXPENSE_EVENTS, variables: { id: ID, delegateOf } }],
          getVariables,
        }}
        width="100%"
        saveOnChange={false}
        canEdit
        submitBtnText="Add comment"
        forceShowActions
        readButton={{
          button: ({ children, ...otherReadBtnProps }) => (
            <Button disabled={disabled} {...otherReadBtnProps}>
              {children}
            </Button>
          ),
          title: "Comment",
          size: "large",
          type: "quaternary",
        }}
        notifyOnError={{
          message: "Add comment",
          description: "Failed to add comment. Please try again.",
        }}
        options={{
          id: "comment",
          initialValue: "",
          rules: [
            {
              whitespace: true,
              message: "Must enter a valid comment.",
            },
          ],
        }}
        item={{
          label: "Comment",
        }}
        element={{
          as: TextArea,
          size: "large",
          autoSize: true,
          autoFocus: true,
          onFocus: () => wrapperFieldRef.current.scrollIntoView(),
        }}
      />
    </div>
  );
};

CommentField.propTypes = {
  data: PropTypes.shape({
    ID: PropTypes.string.isRequired,
    delegateOf: PropTypes.string,
  }),
  disabled: PropTypes.bool,
};

export default CommentField;
