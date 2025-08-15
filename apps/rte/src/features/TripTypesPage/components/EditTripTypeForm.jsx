import { useEffect } from "react";
import PropTypes from "prop-types";

import { Form, Input } from "@core/ui-legacy";

import DataSelector from "../../../components/DataSelector";
import { FieldsWrapper } from "./styledComponents";

const EditTripTypeForm = ({ id, form, rules, element, tripType, closeForm, isDataSelector }) => {
  useEffect(() => {
    let isMounted = true;

    const escFunction = (e) => {
      if ((e.key === "Esc" || e.key === "Escape") && isMounted) closeForm();
    };

    document.addEventListener("keydown", escFunction);

    return () => {
      isMounted = false;
      document.removeEventListener("keydown", escFunction);
    };
  }, [closeForm]);

  return (
    <FieldsWrapper isEditForm>
      <Form.Field
        as={isDataSelector ? DataSelector : Input}
        options={{
          id,
          rules,
          initialValue: tripType[id],
        }}
        item={{
          required: true,
          form,
        }}
        element={{
          size: "large",
          ...element,
        }}
      />
    </FieldsWrapper>
  );
};

EditTripTypeForm.propTypes = {
  id: PropTypes.string.isRequired,
  form: PropTypes.object,
  rules: PropTypes.array,
  tripType: PropTypes.object.isRequired,
  closeForm: PropTypes.func.isRequired,
  isDataSelector: PropTypes.bool,
  element: PropTypes.shape({
    placeholder: PropTypes.string.isRequired,
    children: PropTypes.array,
    "data-testid": PropTypes.string.isRequired,
  }),
};

export default EditTripTypeForm;
