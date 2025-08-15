import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import DynamicFormContext from "../../common/DynamicFormContext";

const Field = styled.li`
  ${({ decorator }) => decorator ?? ""};
`;

const SectionDetails = ({ entity, fields, isTopLevel }) => {
  const { fieldTypeMap } = useContext(DynamicFormContext);

  return (
    <ul className="section-details">
      {fields?.map((field = {}) => {
        const { ID, isVisible, property, decorator, uiType, name } = field;
        const uiValue = uiType === "section" ? name : property;
        const key = ID ?? uiValue;

        const ElementType = fieldTypeMap[uiType];
        if (!isVisible || !ElementType) return null;

        return (
          <Field
            {...{
              key,
              decorator,
              className: !decorator && "section-details__field",
            }}
          >
            <ElementType
              {...{
                entity,
                field,
                isTopLevel,
              }}
            />
          </Field>
        );
      })}
    </ul>
  );
};

SectionDetails.propTypes = {
  entity: PropTypes.object,
  fields: PropTypes.array,
  isTopLevel: PropTypes.bool,
};

export default SectionDetails;
