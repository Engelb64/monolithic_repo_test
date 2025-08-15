import { useMemo } from "react";
import PropTypes from "prop-types";

import DistanceUnitsEditForm from "./DistanceUnitsEditForm";
import ReimbursableRateEditForm from "./ReimbursableRateEditForm";

const MileageFieldsEditForm = ({ formFields, onChange, mileageSection, disabled }) => {
  const fields = useMemo(() => mileageSection?.fields ?? formFields, [formFields, mileageSection]);

  const distanceUnitsField = useMemo(
    () => fields.find((field) => field?.property?.includes(".distanceUnits")),
    [fields],
  );
  const reimbursementRateField = useMemo(
    () => fields.find((field) => field?.property?.includes("reimbursementRate")),
    [fields],
  );

  return (
    <>
      <DistanceUnitsEditForm
        field={distanceUnitsField}
        onChangeValue={onChange}
        disabled={disabled}
      />
      <ReimbursableRateEditForm
        field={reimbursementRateField}
        onChangeValue={onChange}
        disabled={disabled}
      />
    </>
  );
};

MileageFieldsEditForm.propTypes = {
  formFields: PropTypes.array,
  onChange: PropTypes.func,
  mileageSection: PropTypes.object,
  disabled: PropTypes.bool,
};

export default MileageFieldsEditForm;
