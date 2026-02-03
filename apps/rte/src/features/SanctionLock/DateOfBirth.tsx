import { useCallback, type ChangeEvent } from "react";
import styled from "styled-components";

import { Dropdown, Input, type DropdownOption } from "@core/ui";

import LockedScreen from "../../assets/imgs/locked-screen-icon.svg?react";

export const SanctionLockIconStyled = styled(LockedScreen)`
  width: 100%;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

export type DateOfBirthFormData = {
  date: string;
  month: number | "";
  year: string;
};

export type DateOfBirthErrors = {
  date?: string;
  month?: string;
  year?: string;
};

const months = Array.from({ length: 12 }, (_, i) => {
  return new Date(0, i).toLocaleString("en-US", { month: "long" });
});
const monthsOptions: DropdownOption<number>[] = months.map((e, i) => ({ value: i, label: e }));

type DateOfBirthProps = {
  errors: DateOfBirthErrors;
  formData: DateOfBirthFormData;
  setErrors: (errors: DateOfBirthErrors | ((prev: DateOfBirthErrors) => DateOfBirthErrors)) => void;
  setFormData: (
    formData: DateOfBirthFormData | ((prev: DateOfBirthFormData) => DateOfBirthFormData),
  ) => void;
};

const DateOfBirth = ({ formData, errors, setErrors, setFormData }: DateOfBirthProps) => {
  const { month: monthErr, year: yearErr, date: dateErr } = errors;

  const handleMonthChange = useCallback(
    (e: DropdownOption<number> | null) => {
      setErrors((prev) => ({ ...prev, month: "" }));
      setFormData((prev) => ({ ...prev, month: e?.value ?? "" }));
    },
    [setErrors, setFormData],
  );

  const handleInputChange = useCallback(
    (property: keyof DateOfBirthFormData) => (e: ChangeEvent<HTMLInputElement>) => {
      setErrors((prev) => ({ ...prev, [property]: "" }));
      setFormData((prev) => ({ ...prev, [property]: e.target.value }));
    },
    [setErrors, setFormData],
  );

  return (
    <fieldset className="flex flex-col gap-4 sm:flex-row sm:gap-6">
      <legend className="sr-only">Date of Birth</legend>
      <div className="flex-1">
        <label htmlFor="dob-date" className="sr-only">
          Day
        </label>
        <Input
          value={formData.date}
          error={dateErr}
          type="number"
          onChange={handleInputChange("date")}
          placeholder="DD"
          aria-label="Date of birth, Day"
          id="dob-date"
          aria-describedby={dateErr ? "dob-date-error" : "dob-section-label"}
          tabIndex={0}
        />
        {dateErr && (
          <div
            id="dob-date-error"
            role="alert"
            style={{
              position: "absolute",
              left: "-10000px",
              width: "1px",
              height: "1px",
              overflow: "hidden",
            }}
          >
            {dateErr}
          </div>
        )}
      </div>
      <div className="flex-1">
        <label htmlFor="dob-month" id="dob-month-label" className="sr-only">
          Month
        </label>
        <Dropdown
          onChange={handleMonthChange}
          value={typeof formData.month === "number" ? monthsOptions[formData.month] : null}
          options={monthsOptions}
          isClearable={false}
          isSearchable={false}
          error={monthErr}
          placeholder="Month"
          ariaLabel="Select month"
        />
        {monthErr && (
          <div
            id="dob-month-error"
            role="alert"
            style={{
              position: "absolute",
              left: "-10000px",
              width: "1px",
              height: "1px",
              overflow: "hidden",
            }}
          >
            {monthErr}
          </div>
        )}
      </div>

      <div className="flex-1">
        <label htmlFor="dob-year" className="sr-only">
          Year
        </label>
        <Input
          value={formData.year}
          error={yearErr}
          type="number"
          onChange={handleInputChange("year")}
          placeholder="YYYY"
          aria-label="Date of birth, Year"
          id="dob-year"
          aria-describedby={yearErr ? "dob-year-error" : "dob-section-label"}
          tabIndex={0}
        />
        {yearErr && (
          <div
            id="dob-year-error"
            role="alert"
            style={{
              position: "absolute",
              left: "-10000px",
              width: "1px",
              height: "1px",
              overflow: "hidden",
            }}
          >
            {yearErr}
          </div>
        )}
      </div>
    </fieldset>
  );
};

export default DateOfBirth;
