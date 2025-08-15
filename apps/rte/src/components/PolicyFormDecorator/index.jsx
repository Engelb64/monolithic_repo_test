import PropTypes from "prop-types";

const PolicyFormDecorator = ({ as, property, componentProps, onChange }) => {
  const fields = [];
  if (property)
    fields.push({
      property,
      type: property,
      required: true,
    });

  return fields.map((field) => {
    const {
      required,
      description,
      hidden,
      custom,
      type,
      property: fieldProperty,
      ...otherFieldProps
    } = field || {};

    if (hidden) return null;

    const ElementType = as;

    return (
      <ElementType
        key={fieldProperty}
        onChange={onChange}
        {...otherFieldProps}
        {...componentProps}
        property={fieldProperty}
        label={description}
        required={required}
      />
    );
  });
};

PolicyFormDecorator.propTypes = {
  as: PropTypes.any.isRequired,
  property: PropTypes.string,
  componentProps: PropTypes.object,
  onChange: PropTypes.func,
};

export default PolicyFormDecorator;
