import { useCallback, type ChangeEvent } from "react";
import styled from "styled-components";

import { Dropdown, Input } from "@core/ui";

import LockedScreen from "../../assets/imgs/locked-screen-icon.svg?react";

export const SanctionLockIconStyled = styled(LockedScreen)`
  width: 100%;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

export type DateOfBirthFormData = {
  date: number;
  month: number;
  year: number;
};

export type DateOfBirthErrors = {
  date?: string;
  month?: string;
  year?: string;
};

const months = Array.from({ length: 12 }, (_, i) => {
  return new Date(0, i).toLocaleString("en-US", { month: "long" });
});
const monthsOptions = months.map((e, i) => ({ value: i, label: e }));

const DateOfBirth = ({ formData, errors, setErrors, setFormData }) => {
  const { month: monthErr, year: yearErr, date: dateErr } = errors;
  const handleMonthChange = useCallback(
    (e) => {
      setErrors((prev) => ({ ...prev, month: "" }));
      setFormData((prev) => ({ ...prev, month: e!.value }));
    },
    [setErrors, setFormData],
  );

  const handleInputChange = useCallback(
    (property) => (e: ChangeEvent<HTMLInputElement>) => {
      setErrors((prev) => ({ ...prev, [property]: "" }));
      setFormData((prev) => ({ ...prev, [property]: e.target.value }));
    },
    [setErrors, setFormData],
  );

  return (
    <div className="flex flex-row ">
      <div className="w-1/3 pr-4">
        <Input
          value={formData.date}
          error={dateErr}
          type="number"
          onChange={handleInputChange("date")}
          placeholder="DD"
        />
      </div>
      <div className="w-1/3">
        <Dropdown
          onChange={handleMonthChange}
          value={monthsOptions[formData.month]}
          options={monthsOptions}
          isClearable={false}
          isSearchable={false}
          error={monthErr}
          placeholder="Select"
        />
      </div>

      <div className="w-1/3 pl-4">
        <Input
          value={formData.year}
          error={yearErr}
          type="number"
          onChange={handleInputChange("year")}
          placeholder="YYYY"
        />
      </div>
    </div>
  );
};

export default DateOfBirth;
