import { useCallback, useMemo, type ChangeEvent, type Dispatch, type SetStateAction } from "react";

import { Dropdown, Input, Label, Text } from "@core/ui";
import type { DropdownOption } from "@core/ui/components/Dropdown";

import { useGooglePlaces } from "../../../../common/useGooglePlaces";
import { StatesAndProvinces } from "../../../../utils/statesAndProvinces";
import { countriesMap, COUNTRY_OPTIONS } from "../../cardsExpiration.utils";
import type { AddressInput, AddressInputErrors, States } from "../../types";

type AddressFormProps = {
  errors: AddressInputErrors;
  formData: AddressInput;
  handleUsedAutocomplete: (boolean) => void;
  setErrors: Dispatch<React.SetStateAction<AddressInputErrors>>;
  setFormData: Dispatch<SetStateAction<AddressInput>>;
};

const MAX_DROPDOWN_HEIGHT = 120;
export const AddressForm = ({
  formData,
  setFormData,
  errors,
  setErrors,
  handleUsedAutocomplete,
}: AddressFormProps) => {
  const { status, data, setValue, getZipCode } = useGooglePlaces();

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
    [data, setFormData, getZipCode, setErrors, handleUsedAutocomplete],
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
    (e: DropdownOption<AddressInput["state"]>) => {
      setFormData((prev) => ({ ...prev, state: e!.value as AddressInput["state"] }));
      handleUsedAutocomplete(false);
    },
    [setFormData, handleUsedAutocomplete],
  );

  const codeText = formData.country === "CAN" ? "Postal Code" : "Zip Code";
  // @ts-expect-error Mapping from read only property
  const stateOrProvinceOptions: DropdownOption<States>[] =
    StatesAndProvinces.getAllByCountryISOAlpha3Code(formData.country ?? "USA");
  const selectedState = useMemo(() => {
    return stateOrProvinceOptions.find((option) => option?.value === formData.state) || null;
  }, [formData.state, stateOrProvinceOptions]);
  const selectedCountry = useMemo(() => {
    return COUNTRY_OPTIONS.find((option) => option?.value === formData.country) || null;
  }, [formData.country]);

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
      />
      <div className="basis-4/6 pr-4">
        <Label htmlFor="shipping-preference-state" className="mb-1 mt-4">
          {formData.country === "USA" ? "State" : "Province"}*
        </Label>
        <Dropdown
          value={selectedState}
          options={stateOrProvinceOptions ?? []}
          onChange={handleStateChange}
          isClearable
          placeholder="State"
          error={errors.state}
          hideSelectedOptions={false}
          maxMenuHeight={MAX_DROPDOWN_HEIGHT}
        />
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
        />
      </div>
    </div>
  );
};
