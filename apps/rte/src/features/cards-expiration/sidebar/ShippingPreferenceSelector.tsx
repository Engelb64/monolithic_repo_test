import { useCallback, useContext, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import dayjs from "dayjs";
import { z } from "zod";

import { Button, Sidebar } from "@core/ui";

import { CardExpirationContext } from "../../../common/contexts/CardExpirationProvider";
import { showErrorToast, showSuccessToast } from "../../../components/Toast";
import { useIsHRISLinked } from "../../../services/rest/hris";
import { wrapRequest } from "../../../services/rest/utils";
import { checkSuggestions, DATE_FORMAT, validateInternally } from "../cardsExpiration.utils";
import { InvalidAddressModal } from "../modals/InvalidAddressModal";
import type { AddressInput, AddressInputErrors, ShippingPreferences, Step, Steps } from "../types";
import { PreferenceReview, ShippingPreference, Suggestion, Unlink } from "./steps";

export const ShippingPreferenceSelector = () => {
  const {
    showSidebar,
    orgAddress,
    expirationYYMM,
    setPreferenceEndDate,
    cardProgramId,
    currentStep,
    setCurrentStep,
    setShowSidebar,
    currentPreference,
    refetchBanners,
  } = useContext(CardExpirationContext);
  const [preference, setPreference] = useState<ShippingPreferences>(currentPreference);
  const [selection, setSelection] = useState<"suggested" | "original">("suggested");
  const [showInvalidAddressModal, setShowInvalidAddressModal] = useState(false);
  const [errors, setErrors] = useState<AddressInputErrors>({});
  const [confirm, setConfirm] = useState(false);
  const showToastMessage = useRef(false);
  const suggestedAddress = useRef<AddressInput>();
  const usedAutoComplete = useRef(false);

  const defaultAddress: AddressInput = useMemo(
    () => ({
      line1: orgAddress.address1,
      line2: orgAddress.address2 ?? "",
      city: orgAddress.city,
      state: orgAddress.state as AddressInput["state"],
      zipCode: orgAddress.postalCode,
      country: orgAddress.country,
    }),
    [
      orgAddress.address1,
      orgAddress.address2,
      orgAddress.city,
      orgAddress.state,
      orgAddress.postalCode,
      orgAddress.country,
    ],
  );

  const [formData, setFormData] = useState(defaultAddress);

  const handleError = useCallback(
    (error: unknown) => {
      window.console.error(error);
      setShowSidebar(false);
      setFormData(defaultAddress);
      showErrorToast("Shipping address verification failed", "An error occurred please try again.");
    },
    [setShowSidebar, defaultAddress],
  );

  const { mutateAsync, isLoading } = useMutation({
    mutationFn: (data: AddressInput) =>
      wrapRequest({
        method: "PUT",
        url: `/card-reissuance/v3.0/${cardProgramId}/shippingpreference`,
        data: {
          shippingPreference: { preference },
          ...(preference === "central"
            ? {
                centralAddress: {
                  address1: data.line1,
                  address2: data.line2,
                  city: data.city,
                  state: data.state,
                  country: data.country,
                  postalCode: data.zipCode,
                },
              }
            : {}),
        },
        schema: z.number(),
      }),
    onSuccess: async () => {
      showToastMessage.current = true;
      setCurrentStep("review");
      await refetchBanners();
    },
    onError: handleError,
  });

  const handleClose = useCallback(() => {
    setShowSidebar(false);
    if (showToastMessage.current) {
      showSuccessToast("Shipping preference selected");
      showToastMessage.current = false;
    }
  }, [setShowSidebar]);

  const isHRISLinked = useIsHRISLinked();

  const onSelectionSubmit = useCallback(async () => {
    if (preference === "individual_verified" && isHRISLinked) {
      setCurrentStep("unlink");
      return;
    }

    if (preference === "central") {
      const { hasErrors, issues } = validateInternally(formData);
      setErrors(issues || {});
      if (hasErrors) return;
      if (!usedAutoComplete.current) {
        try {
          const suggestion = await checkSuggestions(formData);
          if (suggestion) {
            suggestedAddress.current = suggestion;
            setCurrentStep("suggestion");
            return;
          }
          setShowInvalidAddressModal(true);
          return;
        } catch (error) {
          handleError(error);
          return;
        }
      }
    }

    void mutateAsync(formData);
  }, [formData, preference, isHRISLinked, mutateAsync, setCurrentStep, handleError]);

  const handleUnlink = useCallback(async () => {
    await mutateAsync(formData);
    setCurrentStep("review");
  }, [formData, mutateAsync, setCurrentStep]);

  const handleSuggestion = useCallback(async () => {
    if (!suggestedAddress.current) return;
    const chosenAddress = selection === "suggested" ? suggestedAddress.current : formData;
    await mutateAsync(chosenAddress);
    setFormData(chosenAddress);
    setCurrentStep("review");
  }, [mutateAsync, setCurrentStep, formData, selection]);

  const handleVerifyInvalidAddress = useCallback(async () => {
    await mutateAsync(formData);
    setShowInvalidAddressModal(false);
    handleClose();
  }, [handleClose, formData, mutateAsync]);

  const expirationDate = dayjs(expirationYYMM, "YYMM").utc().endOf("month").format(DATE_FORMAT);
  const setPreferenceDeadline = setPreferenceEndDate.format(DATE_FORMAT);

  const handleUsedAutocomplete = (used: boolean) => {
    usedAutoComplete.current = used;
  };

  const steps: Record<Steps, Step> = {
    selection: {
      title: "Set your shipping preference",
      content: (
        <ShippingPreference
          confirm={confirm}
          setConfirm={setConfirm}
          preference={preference}
          setPreference={setPreference}
          formData={formData}
          setFormData={setFormData}
          errors={errors}
          setErrors={setErrors}
          handleUsedAutocomplete={handleUsedAutocomplete}
          expirationDate={expirationDate}
          setPreferenceDeadline={setPreferenceDeadline}
        />
      ),
      actions: [
        <div key="placeholder" />, // buttons render left to right
        <Button
          key="Submit"
          text="Submit"
          onClick={onSelectionSubmit}
          disabled={!confirm}
          isLoading={isLoading}
          size="large"
        />,
      ],
    },
    suggestion: {
      title: "Enter your new shipping address",
      description:
        "There was an issue with the address that you've entered, we've come up with a suggestion below. Please choose the version that you would like to use. You can also return to the previous stage to edit the address.",
      descriptionColor: "text-400",
      content: (
        <Suggestion
          originalAddress={formData}
          suggestedAddress={suggestedAddress.current}
          selection={selection}
          setSelection={setSelection}
        />
      ),
      actions: [
        <Button
          key="back"
          text="Back"
          variant="secondary"
          onClick={() => setCurrentStep("selection")}
          size="large"
        />,
        <Button
          key="Submit"
          text="Submit"
          onClick={handleSuggestion}
          isLoading={isLoading}
          size="large"
        />,
      ],
    },
    unlink: {
      title: "Address field will unlink",
      description: "We noticed that your organization is currently configured with HR Connect.",
      content: <Unlink />,
      actions: [
        <Button
          key="back"
          text="Back"
          variant="secondary"
          onClick={() => setCurrentStep("selection")}
          size="large"
        />,
        <Button
          key="submit"
          text="Submit"
          onClick={handleUnlink}
          isLoading={isLoading}
          size="large"
        />,
      ],
    },
    review: {
      title: "Card renewal shipping preference",
      description: `Thank you for submitting your shipping preference. You can change your preference at any time before ${setPreferenceDeadline}.`,
      descriptionColor: "text-400",
      content: (
        <PreferenceReview
          shippingPreference={preference}
          address={formData}
          setStep={setCurrentStep}
        />
      ),
      actions: [
        <div key="placeholder" />, // buttons render left to right
        <Button key="Close" text="Close" onClick={handleClose} size="large" />,
      ],
    },
  };

  const { title, content, actions, description, descriptionColor } = steps[currentStep] ?? {};

  return (
    <>
      <Sidebar
        title={title}
        description={description}
        descriptionColor={descriptionColor}
        currentStep={0}
        actionButtons={actions}
        open={showSidebar}
        onClose={handleClose}
        hideSeparator
      >
        {content}
      </Sidebar>
      <InvalidAddressModal
        line1={formData.line1}
        line2={formData.line2}
        city={formData.city}
        zipCode={formData.zipCode}
        state={formData.state ?? ""}
        country={formData.country}
        showInvalidAddressModal={showInvalidAddressModal}
        setShowInvalidAddressModal={setShowInvalidAddressModal}
        handleVerifyInvalidAddress={handleVerifyInvalidAddress}
      />
    </>
  );
};
