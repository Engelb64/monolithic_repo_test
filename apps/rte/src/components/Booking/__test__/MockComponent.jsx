import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../../common/ExpenseDetailsContext";

const MockComponent = ({ form, children }) => (
  <ExpenseDetailsContext.Provider
    value={{
      form,
      canEdit: true,
      toggleBookingWarningModal: () => {},
      tmcEnabled: true,
    }}
  >
    {children}
  </ExpenseDetailsContext.Provider>
);

MockComponent.propTypes = {
  form: PropTypes.object,
  children: PropTypes.node,
};

export default Form.create({})(MockComponent);
