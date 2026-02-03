import { useCallback, useMemo, type ChangeEvent, type Dispatch, type SetStateAction } from "react";

import { Dropdown, Input, Label, Text } from "@core/ui";
import type { DropdownOption } from "@core/ui/components/Dropdown";

import { useGooglePlaces } from "../../../../common/useGooglePlaces";
import { StatesAndProvinces } from "../../../../utils/statesAndProvinces";
import { getCountriesMap, getCountryOptions } from "../../cardsExpiration.utils";
import type { AddressInput, AddressInputErrors, States } from "../../types";

type AddressFormProps = {
  errors: AddressInputErrors;
  formData: AddressInput;
  handleUsedAutocomplete: (boolean) => void;
  setErrors: Dispatch<React.SetStateAction<AddressInputErrors>>;
  setFormData: Dispatch<SetStateAction<AddressInput>>;
  showExpandedCountryList?: boolean;
};

const MAX_DROPDOWN_HEIGHT = 120;

const getStateLabel = (country: string | null) => {
  if (country === "USA") return "State";
  if (country === "CAN") return "Province";
  return "State/Province";
};
export const AddressForm = ({
  formData,
  setFormData,
  errors,
  setErrors,
  handleUsedAutocomplete,
  showExpandedCountryList = false,
}: AddressFormProps) => {
  const { status, data, setValue, getZipCode } = useGooglePlaces();
  const COUNTRY_OPTIONS = useMemo(
    () => getCountryOptions(showExpandedCountryList),
    [showExpandedCountryList],
  );
  const suggestions = useMemo(
    () =>
      status === "OK" && data
        ? data.map(({ description, place_id }) => ({
            label: description,
            value: place_id,
          }))
        : [],
    [data, status],
  );

  const handleSuggestionSelect = useCallback(
    (e: DropdownOption) => {
      setFormData((prev) => ({ ...prev, line1: e?.label ?? "" }));
      handleUsedAutocomplete(false);
      const place = data.find(({ place_id }) => place_id === e?.value);
      if (!place) return;

      const [city, state, country] = place.structured_formatting.secondary_text.split(", ");

      const setAddress = async () => {
        const zipCode = await getZipCode(e?.label);
        const countriesMap = getCountriesMap(showExpandedCountryList);
        setFormData(
          (prev) =>
            ({
              ...prev,
              line1: place.structured_formatting.main_text ?? "",
              city: city ?? "",
              state: state ?? ("" as AddressInput["state"]),
              zipCode: zipCode ?? "",
              country: countriesMap[country ?? ""] as AddressInput["country"],
            }) as AddressInput,
        );
        setErrors({});
        handleUsedAutocomplete(true);
      };

      void setAddress();
    },
    [data, setFormData, getZipCode, setErrors, handleUsedAutocomplete, showExpandedCountryList],
  );

  const handleInputChange = useCallback(
    (property: keyof AddressInput) => (e: ChangeEvent<HTMLInputElement>) => {
      setFormData((prev) => ({ ...prev, [property]: e.target.value }));
      if (property !== "line2") handleUsedAutocomplete(false);
    },
    [setFormData, handleUsedAutocomplete],
  );

  const handleCountryChange = useCallback(
    (e: DropdownOption<AddressInput["country"]>) => {
      setFormData((prev) => ({ ...prev, country: e?.value || null }));
      handleUsedAutocomplete(false);
    },
    [setFormData, handleUsedAutocomplete],
  );
  const handleStateChange = useCallback(
    (e: DropdownOption<AddressInput["state"]> | null) => {
      setFormData((prev) => ({ ...prev, state: e?.value ?? null }));
      handleUsedAutocomplete(false);
    },
    [setFormData, handleUsedAutocomplete],
  );

  const codeText = formData.country === "CAN" ? "Postal Code" : "Zip Code";

  const stateLabel = getStateLabel(formData.country);

  // @ts-expect-error Mapping from read only property
  const stateOrProvinceOptions: DropdownOption<States>[] = useMemo(() => {
    if (showExpandedCountryList && formData.country && !["USA", "CAN"].includes(formData.country)) {
      return [];
    }
    return StatesAndProvinces.getAllByCountryISOAlpha3Code(formData.country ?? "USA") || [];
  }, [showExpandedCountryList, formData.country]);

  const selectedState = useMemo(() => {
    return stateOrProvinceOptions?.find((option) => option?.value === formData.state) || null;
  }, [formData.state, stateOrProvinceOptions]);
  const selectedCountry = useMemo(() => {
    return COUNTRY_OPTIONS.find((option) => option?.value === formData.country) || null;
  }, [formData.country, COUNTRY_OPTIONS]);

  return (
    <div className="flex flex-row flex-wrap px-1 pb-2">
      <div className="w-full">
        <Text weight="extra-bold" className="mb-1 mt-4 text-sm">
          Address line 1*
        </Text>
        <Dropdown
          value={formData.line1 ? { label: formData.line1, value: formData.line1 } : null}
          placeholder="Address line 1"
          options={suggestions}
          onChange={handleSuggestionSelect}
          onInputChange={setValue}
          hideDropdownIndicator
          isCreatable
          isClearable
          error={errors.line1}
          inputEditable
          id="address-line1-dropdown"
          inputId="address-line1"
          labelId="address-line1-label"
          describedByIds={errors.line1 ? ["address-line1-error"] : undefined}
          noOptionsMessage="No results"
          ariaLabel="Address line 1"
        />
      </div>
      <Label htmlFor="shipping-preference-line2" className="mb-1 mt-4">
        Apt., suite, unit number, etc. (optional)
      </Label>
      <Input
        value={formData.line2}
        onChange={handleInputChange("line2")}
        id="shipping-preference-line2"
        placeholder="Apt., suite, unit number, etc."
        aria-label="Address line 2 (optional)"
      />
      <Label htmlFor="shipping-preference-city" className="mb-1 mt-4">
        City*
      </Label>
      <Input
        value={formData.city}
        onChange={handleInputChange("city")}
        id="shipping-preference-city"
        placeholder="City"
        error={errors.city}
        aria-label="City"
      />
      <div className="basis-4/6 pr-4">
        <Label htmlFor="shipping-preference-state-dropdown" className="mb-1 mt-4" id="state-label">
          {stateLabel}
          {showExpandedCountryList && formData.country && !["USA", "CAN"].includes(formData.country)
            ? ""
            : "*"}
        </Label>
        {showExpandedCountryList &&
        formData.country &&
        !["USA", "CAN"].includes(formData.country) ? (
          <Input
            value={formData.state || ""}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, state: e.target.value as AddressInput["state"] }));
              handleUsedAutocomplete(false);
            }}
            id="shipping-preference-state"
            placeholder={stateLabel}
            error={errors.state}
            aria-label={`${stateLabel} (text input)`}
          />
        ) : (
          <Dropdown
            value={selectedState}
            options={stateOrProvinceOptions ?? []}
            onChange={handleStateChange}
            isClearable
            placeholder={stateLabel}
            error={errors.state}
            hideSelectedOptions={false}
            maxMenuHeight={MAX_DROPDOWN_HEIGHT}
            id="province-state-dropdown"
            inputId="shipping-preference-state-dropdown"
            labelId="state-label"
            describedByIds={errors.state ? ["state-error"] : undefined}
            noOptionsMessage="No results"
            ariaLabel={`Select ${stateLabel.toLowerCase()}`}
          />
        )}
        {errors.state && (
          <div
            id="state-error"
            role="alert"
            style={{
              position: "absolute",
              left: "-10000px",
              width: "1px",
              height: "1px",
              overflow: "hidden",
            }}
          >
            {errors.state}
          </div>
        )}
      </div>
      <div className="basis-2/6">
        <Label htmlFor="shipping-preference-zip" className="mb-1 mt-4">
          {codeText}*
        </Label>
        <Input
          value={formData.zipCode}
          onChange={handleInputChange("zipCode")}
          id="shipping-preference-zip"
          placeholder={codeText}
          error={errors.zipCode}
          aria-label={codeText}
        />
      </div>
      <div className="w-full">
        <Text weight="extra-bold" className="mb-1 mt-4 text-sm">
          Country*
        </Text>
        <Dropdown
          value={selectedCountry}
          options={COUNTRY_OPTIONS}
          onChange={handleCountryChange}
          isClearable
          placeholder="Country"
          error={errors.country}
          hideSelectedOptions
          id="country-dropdown"
          inputId="country"
          labelId="country-label"
          describedByIds={errors.country ? ["country-error"] : undefined}
          noOptionsMessage="No results"
          ariaLabel="Select country"
        />
      </div>
    </div>
  );
};
