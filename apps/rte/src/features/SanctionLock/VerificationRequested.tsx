import { useCallback, useRef, useState } from "react";
import { useMediaQuery } from "react-responsive";
import styled from "styled-components";

import { Button, Card, Text } from "@core/ui";

import LockedScreenIcon from "../../assets/imgs/locked-screen-icon.svg?react";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import { showErrorToast } from "../../components/Toast";
import { API_URL, fetchWithToken, getUriWithCorsProxy } from "../../services/rest/api";
import { MIME_TYPES } from "../../utils/constants";
import {
  checkSuggestions,
  validateInternally as validateAddressInternally,
} from "../cards-expiration/cardsExpiration.utils";
import { AddressForm } from "../cards-expiration/sidebar/steps/AddressForm";
import { Suggestion } from "../cards-expiration/sidebar/steps/Suggestion";
import type { AddressInput, AddressInputErrors } from "../cards-expiration/types";
import { CenterLogoStyled, Version } from "../LoginPage/styles";
import DateOfBirth, { type DateOfBirthErrors } from "./DateOfBirth";
import VerificationProcessing from "./VerificationProcessing";

const { MOBILE } = MQBreakPoints;

// https://github.com/touchstone-id/core/blob/main/apps/rte/src/features/cards-expiration/sidebar/steps/AddressForm.tsx
export const SanctionLockIconStyled = styled(LockedScreenIcon)`
  width: 100%;
  display: block;
  margin-bottom: 1.5rem;
  text-align: center;
`;

const version = import.meta.env.REACT_APP_VERSION?.slice(0, 5) || "";

export type Steps = "verify" | "suggestion" | "processing";

const isValidDateCheck = (dateString): boolean =>
  Boolean(dateString.match(/^(0?[1-9]|[12][0-9]|3[01])$/));
const isValidYearCheck = (yearString): boolean => {
  const currentYear = new Date().getFullYear();
  const year = Number.parseInt(yearString, 10);
  return Boolean(yearString.match(/^(19|20)[0-9]{2}$/) && currentYear > year);
};

const SanctionLockScreen = () => {
  const isMobile = useMediaQuery({
    query: MOBILE.query,
  });

  const [formData, setFormData] = useState({
    line1: "",
    line2: "",
    city: "",
    state: null,
    zipCode: "",
    country: null,
  });
  const [dobFormData, setDoBFormData] = useState({
    month: "",
    year: "",
    date: "",
  });

  const [addressErrors, setAddressErrors] = useState({});
  const [dobErrors, setDoBErrors] = useState<DateOfBirthErrors>({});
  // const [dob, setDOB] = useState("");
  const [isFormLoading, setIsFormLoading] = useState(false);
  const suggestedAddress = useRef<AddressInput>();
  const [selection, setSelection] = useState<"suggested" | "original">("suggested");
  const [currentStep, setCurrentStep] = useState<Steps>("verify");

  const usedAutoComplete = useRef(false);
  const handleUsedAutocomplete = (used) => {
    usedAutoComplete.current = used;
  };
  const validateDate = useCallback((dobData) => {
    const { year, month, date } = dobData;

    const paddedDate = String(date).padStart(2, "0");
    const paddedMonth = String(month + 1).padStart(2, "0");
    const dateErrs: DateOfBirthErrors = {};
    setDoBErrors(() => {
      if (!(typeof month === "number") || !year || !date) {
        if (!month) dateErrs.month = "Month is required";
        if (!year) dateErrs.year = "Year is required";
        if (!date) dateErrs.date = "Date is required";
        return dateErrs;
      }

      const isValidDay = isValidDateCheck(date);
      const isValidYear = isValidYearCheck(year);
      const formedDate = new Date(`${year}-${paddedMonth}-${paddedDate}`);
      // If called with an invalid date string, or if the date to be constructed will have
      // a timestamp less than -8,640,000,000,000,000 or greater than 8,640,000,000,000,000 milliseconds,
      // it returns an invalid date (a Date object whose toString() method
      // returns "Invalid Date" and valueOf() method returns NaN).
      const invalidDate = formedDate.toString() === "Invalid Date";
      if (!isValidDay || invalidDate) {
        dateErrs.date = "Invalid date";
      }
      if (!isValidYear) {
        dateErrs.year = "Invalid year";
      }
      return dateErrs;
    });
    return { hasErrors: Object.keys(dateErrs).length > 0 };
  }, []);

  const handleSubmit = useCallback(async () => {
    const { month, year, date } = dobFormData;
    const dob = `${year}-${String(month + 1).padStart(2, "0")}-${String(date).padStart(2, "0")}`;
    try {
      setIsFormLoading(true);
      const res = await fetchWithToken(
        getUriWithCorsProxy(`${API_URL}/users/v3.0/me/incrementalinfo`),
        {
          method: "PUT",
          mode: "cors",
          headers: {
            "Content-Type": MIME_TYPES.json,
          },
          body: JSON.stringify({
            DOB: dob,
            homeAddress: formData,
          }),
        },
      );
      if (res.status !== 204) {
        setIsFormLoading(false);
        showErrorToast("Something went wrong. Please try again later");
        return;
      }
      setIsFormLoading(false);
      setCurrentStep("processing");
    } catch (error) {
      setIsFormLoading(false);
      showErrorToast("Something went wrong. Please try again later");
      window.console.error(error);
    }
  }, [formData, dobFormData]);

  const handleNext = useCallback(async () => {
    const { line1, line2 } = formData;
    const poBoxRegex = /\bP\.?\s*O\.?\s*Box\b/i;
    const isLine1POBox = poBoxRegex.test(line1);
    const isLine2POBox = poBoxRegex.test(line2);
    const poBoxError: AddressInputErrors = {};

    const { hasErrors, issues } = validateAddressInternally(formData);
    const { hasErrors: dobHasErrors } = validateDate(dobFormData);
    if (isLine1POBox || isLine2POBox) {
      if (isLine1POBox) poBoxError.line1 = "PO Box addresses are not allowed.";
      // TODO: line2 has no error handling
      // if (isLine2POBox) poBoxError.line2 = "PO Box addresses are not allowed.";
      setAddressErrors(poBoxError);
    }

    setAddressErrors({ ...poBoxError, ...issues });
    if (hasErrors || Object.keys(poBoxError).length > 0 || dobHasErrors) {
      return;
    }

    try {
      const suggestion = await checkSuggestions(formData);
      if (suggestion) {
        suggestedAddress.current = suggestion;
      }
      setCurrentStep("suggestion");
    } catch {
      showErrorToast("Something went wrong. Please try again later");
    }
  }, [formData, dobFormData, validateDate]);

  if (currentStep === "processing") {
    return <VerificationProcessing />;
  }
  return (
    <CenteredPageTemplate>
      {!isMobile && <CenterLogoStyled role="img" aria-label="Center" />}
      <Card size="large" className={`${isMobile ? "" : "w-[544px]"}`}>
        {isMobile && <CenterLogoStyled role="img" aria-label="Center" />}
        <div className="pb-4 text-center">
          <Text variant="large" color="text-500" className="pb-1">
            Verify your identity
          </Text>
        </div>
        <Text variant="medium">
          We collect, update, and maintain the information of our customers to help protect against
          financial crimes. To comply with our regulatory obligations, we require additional
          information.
        </Text>
        <br />
        <Text variant="medium">
          To proceed, please provide the requested information. Your prompt response will help us
          serve you better.
        </Text>
        <br />
        {currentStep === "verify" && (
          <>
            <Text variant="medium" weight="bold">
              1. Date of birth{" "}
            </Text>
            <DateOfBirth
              formData={dobFormData}
              errors={dobErrors}
              setErrors={setDoBErrors}
              setFormData={setDoBFormData}
            />
            <br />
            <Text variant="medium" weight="bold">
              2. Home Address
            </Text>

            <AddressForm
              formData={formData}
              // @ts-expect-error TS2322
              setFormData={setFormData}
              errors={addressErrors}
              setErrors={setAddressErrors}
              handleUsedAutocomplete={handleUsedAutocomplete}
            />
            <Button
              onClick={() => handleNext()}
              size="large"
              text="Next"
              className="my-8 w-full p-8"
            />
            <p className="text-center text-md">
              Need help?{" "}
              <a href="https://getcenter.my.site.com/s/contactsupport">Contact support</a>
            </p>
          </>
        )}
        {currentStep === "suggestion" && (
          <>
            <Suggestion
              originalAddress={formData as AddressInput}
              suggestedAddress={suggestedAddress.current}
              selection={selection}
              setSelection={setSelection}
            />
            <div>
              <Button
                onClick={() => setCurrentStep("verify")}
                size="large"
                text="Back"
                variant="secondary"
                className="mt-8 w-full p-8"
              />
              <Button
                onClick={handleSubmit}
                size="large"
                text="Submit"
                isLoading={isFormLoading}
                className="mt-4 w-full p-8"
              />
            </div>
          </>
        )}
        {isMobile && <Version>Center ID v. ({version})</Version>}{" "}
      </Card>
      {!isMobile && <Version>Center ID v. ({version})</Version>}{" "}
    </CenteredPageTemplate>
  );
};

export default SanctionLockScreen;
