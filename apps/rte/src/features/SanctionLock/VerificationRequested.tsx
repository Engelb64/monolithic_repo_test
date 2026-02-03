import { useCallback, useContext, useRef, useState } from "react";
import { useMutation } from "react-apollo";
import { useMediaQuery } from "react-responsive";
import styled from "styled-components";

import { Button, Card, Text } from "@core/ui";

import LockedScreenIcon from "../../assets/imgs/locked-screen-icon.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import { MQBreakPoints } from "../../common/core-refactor/MQBreakPoints";
import CenteredPageTemplate from "../../components/CenteredPageTemplate";
import { showErrorToast } from "../../components/Toast";
import { SET_AUTH } from "../../services/graphql/mutations";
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
import DateOfBirth, { type DateOfBirthErrors, type DateOfBirthFormData } from "./DateOfBirth";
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
  const authUser = useContext(AuthUserContext);
  const [setAuthMutation] = useMutation(SET_AUTH, {
    ignoreResults: true,
  });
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
  const [dobFormData, setDoBFormData] = useState<DateOfBirthFormData>({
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

    if (typeof month !== "number" || !year || !date) {
      showErrorToast("Please fill in all date of birth fields");
      return;
    }

    const monthValue = month;
    const yearValue = Number.parseInt(year, 10);
    const dateValue = Number.parseInt(date, 10);

    if (Number.isNaN(yearValue) || Number.isNaN(dateValue)) {
      showErrorToast("Please enter valid date values");
      return;
    }

    const dob = `${yearValue}-${String(monthValue + 1).padStart(2, "0")}-${String(dateValue).padStart(2, "0")}`;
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

      if (!res.ok) {
        setIsFormLoading(false);
        showErrorToast("Something went wrong. Please try again later");
        return;
      }

      const responseData = await res.json();
      const updatedSanctionStatus = responseData.sanctionStatus;

      setIsFormLoading(false);

      const userScreenedTimestamp = authUser?.userScreenedTimestamp;
      const originalSanctionStatus = authUser?.sanctionStatus;

      if (updatedSanctionStatus === "RegionBlocked") {
        // For region blocked users, we need to reload to update the auth context
        // and let the authorizer handle the redirect
        window.location.reload();
      } else if (originalSanctionStatus === "Screened" && userScreenedTimestamp) {
        // For Screened users, we need to reload to update the auth context with DOB/homeAddress
        // Otherwise authorizer will redirect back to verify since it still sees missing data
        window.location.href = "/";
      } else if (userScreenedTimestamp) {
        // For other users with timestamp (IncrementalInfoRequested), show processing
        setCurrentStep("processing");
      } else {
        // For existing users without timestamp, update auth state and redirect to home
        await setAuthMutation({ variables: { isAuthenticated: true } });
        window.location.href = "/";
      }
    } catch (error) {
      setIsFormLoading(false);
      showErrorToast("Something went wrong. Please try again later");
      window.console.error(error);
    }
  }, [formData, dobFormData, authUser, setAuthMutation]);

  const handleNext = useCallback(async () => {
    const { line1, line2 } = formData;
    const poBoxRegex = /\bP\.?\s*O\.?\s*Box\b/i;
    const isLine1POBox = poBoxRegex.test(line1);
    const isLine2POBox = poBoxRegex.test(line2);
    const poBoxError: AddressInputErrors = {};

    const { hasErrors, issues } = validateAddressInternally(formData, true);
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
        setCurrentStep("suggestion");
      } else {
        await handleSubmit();
      }
    } catch {
      showErrorToast("Something went wrong. Please try again later");
    }
  }, [formData, dobFormData, validateDate, handleSubmit]);

  if (currentStep === "processing") {
    return <VerificationProcessing />;
  }
  return (
    <CenteredPageTemplate>
      {!isMobile && <CenterLogoStyled role="img" aria-label="center logo image" />}
      <Card size="large" className={`${isMobile ? "" : "w-[544px]"}`}>
        {isMobile && <CenterLogoStyled role="img" aria-label="center logo image" />}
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
            <Text variant="medium" weight="bold" id="dob-section-label">
              1. Date of birth{" "}
            </Text>
            <div className="mb-2" aria-live="polite">
              <DateOfBirth
                formData={dobFormData}
                errors={dobErrors}
                setErrors={setDoBErrors}
                setFormData={setDoBFormData}
              />
            </div>
            <Text variant="medium" weight="bold" className="mt-6">
              2. Home Address
            </Text>

            <div aria-live="polite">
              <AddressForm
                formData={formData}
                // @ts-expect-error TS2322
                setFormData={setFormData}
                errors={addressErrors}
                setErrors={setAddressErrors}
                handleUsedAutocomplete={handleUsedAutocomplete}
                showExpandedCountryList
              />
            </div>
            <Button
              onClick={() => handleNext()}
              size="large"
              text="Next"
              className="my-8 w-full p-8"
            />
            <p className="text-center text-md">
              Need help?{" "}
              <a
                href="https://getcenter.my.site.com/s/contactsupport"
                className="inline-flex items-center border-none bg-transparent font-bold underline outline-none transition focus:rounded focus:bg-gray-100 focus:no-underline focus:shadow focus:ring-2 focus:ring-blue-600"
              >
                <span className="font-bold underline focus:underline">Contact support</span>
                <span aria-hidden="true" className="ml-1 flex items-center align-middle">
                  {/* Contact/Support Icon (Headset) */}
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="inline-block align-middle"
                  >
                    <path
                      d="M12 3C7.03 3 3 7.03 3 12v5a2 2 0 002 2h3v-7H5v-1c0-3.86 3.14-7 7-7s7 3.14 7 7v1h-3v7h3a2 2 0 002-2v-5c0-4.97-4.03-9-9-9z"
                      fill="currentColor"
                    />
                  </svg>
                </span>
                <span
                  className="absolute inset-x-0 -bottom-1 h-1 bg-blue-600 opacity-0 focus:opacity-100"
                  aria-hidden="true"
                />
              </a>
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
