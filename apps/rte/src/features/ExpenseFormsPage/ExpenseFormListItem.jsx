import PropTypes from "prop-types";
import styled from "styled-components";

import { Ellipsis, Heading } from "@core/ui-legacy";

const Title = styled(Heading)`
  margin: 0;
`;

const Description = styled.span`
  font-size: 0.75rem;
`;

const ExpenseFormsListItem = ({ form }) => {
  const { name, description } = form;

  return (
    <>
      <Title as="h5" data-testid="expense-form-link">
        <Ellipsis lines={1} tooltip={false}>
          {name}
        </Ellipsis>
      </Title>
      <Description>{description || "No description"}</Description>
    </>
  );
};

ExpenseFormsListItem.propTypes = {
  form: PropTypes.shape({
    name: PropTypes.string.isRequired,
    description: PropTypes.string.isRequired,
  }),
};

export default ExpenseFormsListItem;
