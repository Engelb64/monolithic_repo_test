import { useMemo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import BaseReadOnlyField from "../ReadOnlyField";

const BookingPlatformField = ({ value, field }) => {
  const { id } = useMemo(() => {
    if (!field) {
      return {};
    }
    return {
      id: `${field.property}-${field.ID}`,
      initialValue: value,
    };
  }, [value, field]);

  const ReadOnlyFieldStyled = styled(BaseReadOnlyField)`
    margin-top: 1.25rem !important;

    & > div {
      margin-bottom: 0.438rem;
      font-weight: 600 !important;
      font-size: 1rem !important;
    }
  `;

  return (
    <ReadOnlyFieldStyled
      {...{
        id,
        text: value,
        field,
        label: field.name,
      }}
    />
  );
};

BookingPlatformField.propTypes = {
  value: PropTypes.string,
  field: PropTypes.object,
};

export default BookingPlatformField;
