import { memo, useContext, useEffect } from "react";
import PropTypes from "prop-types";

import { Form } from "@core/ui-legacy";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import DynamicFormContext from "../../common/DynamicFormContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import featureFlags from "../../utils/featureFlags";
import ComponentError from "../ComponentError";
import SectionDetails from "./SectionDetails";

const DynamicForm = ({ entity, form: formFromProps, fields, actions, onSubmit }) => {
  const { setForm, form } = useContext(DynamicFormContext);
  const { toggles } = useContext(AuthUserContext);
  const error = null;

  useEffect(() => {
    setForm(formFromProps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) return <ComponentError size="large" />;
  if (!form) return null;

  return (
    <Form {...{ onSubmit }} tabIndex={0}>
      <SectionDetails
        {...{
          entity,
          fields,
          isTopLevel: userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
        }}
      />
      {actions?.(entity)}
    </Form>
  );
};

DynamicForm.propTypes = {
  form: PropTypes.object,
  fields: PropTypes.array,
  entity: PropTypes.object,
  actions: PropTypes.func,
  onSubmit: PropTypes.func,
};

export default memo(Form.create()(DynamicForm));
