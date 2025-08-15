import { useContext } from "react";
import _get from "lodash/get";
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import { CardExpirationContext } from "../../common/contexts/CardExpirationProvider";
import BaseReadOnlyField from "../ReadOnlyField";

const ReadOnlyFieldStyled = styled(BaseReadOnlyField)`
  margin-left: ${(vcflag) => (vcflag ? "0" : "0.188rem")};

  & > label {
    font-size: ${(vcflag) => vcflag && "1rem !important"};
    font-weight: ${(vcflag) => vcflag && "600 !important"};
  }

  & > div {
    margin-top: ${(vcflag) => (vcflag ? "0" : "0.438rem")};
    font-size: ${(vcflag) => vcflag && "1rem !important"};
    font-weight: ${(vcflag) => vcflag && "300 !important"};
  }
`;

const NoValueLabel = styled.label`
  color: ${Colors.monumental};
`;

const ConcatenateField = ({ entity, field, vcflag }) => {
  const { name: label = "", properties, delimiter: delimiters, isEnabled, tooltip } = field ?? {};
  const { showAddressVerificationFMIcon } = useContext(CardExpirationContext);

  const initialValue = properties?.reduce((acc, property, i) => {
    const value = _get(entity, property) || "";
    const delimiter = (Array.isArray(delimiters) ? delimiters[i] : delimiters) || "";
    return acc + value + (i < properties.length ? delimiter : "");
  }, "");
  const opacity = isEnabled ? 1 : 0.4;

  return (
    <ReadOnlyFieldStyled
      {...{
        required: false,
        label,
        vcflag,
        text: initialValue ?? <NoValueLabel>No value added</NoValueLabel>,
        styleLabel: {
          opacity,
        },
        styleText: {
          whiteSpace: "pre-line",
          opacity,
        },
        tooltip: showAddressVerificationFMIcon ? tooltip : null,
      }}
    />
  );
};

ConcatenateField.propTypes = {
  entity: PropTypes.object,
  field: PropTypes.object,
  vcflag: PropTypes.bool,
};

export default ConcatenateField;
