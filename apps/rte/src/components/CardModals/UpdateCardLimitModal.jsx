import gql from "graphql-tag";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";
import styled from "styled-components";

import { Alert, Form, InputCurrencyNumber, Modal } from "@core/ui-legacy";
import { convertToPennies } from "@core/ui-legacy/utils";

import { validateCardLimitInput } from "../../utils/cards";

const UPDATE_CARD_LIMIT = gql`
  mutation updateCardLimit($id: ID!, $limit: Int!) {
    updateCardLimit(id: $id, limit: $limit) {
      ID
      limit
    }
  }
`;

const AlertStyled = styled(Alert)`
  margin-bottom: 1.25rem !important;
`;

const UpdateCardLimitModal = ({ user, card, form, onOk, ...otherProps }) => {
  const handleUpdateCardLimit = (updateCardLimit) => {
    form.validateFields((err, values) => {
      if (!err) {
        const { limit } = values;
        updateCardLimit({
          variables: { id: card.ID, limit: convertToPennies(limit) },
        });
      }
    });
  };

  return (
    <Mutation
      mutation={UPDATE_CARD_LIMIT}
      onCompleted={() => {
        if (onOk) onOk(user.fullName);
      }}
    >
      {(updateCardLimit, { loading, error }) => (
        <Modal
          {...otherProps}
          visible
          title="Adjust card limit"
          okText="Set new card limit"
          onOk={() => handleUpdateCardLimit(updateCardLimit)}
          okButtonProps={{ type: "primary", loading }}
          cancelButtonProps={{ type: "cancel" }}
        >
          <>
            {error && (
              <AlertStyled
                message="Oops! Something went wrong. Please try again."
                type="error"
                showIcon
              />
            )}
            <p>Enter card limit for {user.fullName}</p>
            <Form hideRequiredMark>
              <Form.Field
                as={InputCurrencyNumber}
                options={{
                  id: "limit",
                  rules: [
                    {
                      validator: validateCardLimitInput,
                    },
                  ],
                }}
                item={{
                  label: "Card limit",
                  form,
                }}
                element={{
                  size: "large",
                }}
              />
            </Form>
          </>
        </Modal>
      )}
    </Mutation>
  );
};

UpdateCardLimitModal.propTypes = {
  user: PropTypes.object.isRequired,
  card: PropTypes.object.isRequired,
  form: PropTypes.object,
  onOk: PropTypes.func,
};

export default Form.create()(UpdateCardLimitModal);
