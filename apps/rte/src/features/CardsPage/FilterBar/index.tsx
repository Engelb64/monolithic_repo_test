import { useCallback, useContext, useMemo, useState, type ChangeEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { capitalize, debounce, isEqual } from "lodash";

import { useFlag } from "@core/feature-flags/clients";
import { Checkbox } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../../common/userHasFeatures";
import { CardTemplatesListSchema } from "../../../services/rest/cardTemplates/cardTemplates";
import { wrapRequest } from "../../../services/rest/utils";
import featureFlags from "../../../utils/featureFlags";
import type { IAuthUser } from "../../UserInfoPage/types";
import CheckboxGroupDropdown from "./CheckboxGroupDropdown";
import { ClearFilterButton } from "./CheckboxGroupDropdown/styles";
import { Container, FiltersContainer, SearchBoxStyled, SearchIconStyled } from "./styles";
import type { CardFormatFilter, CardStatusFilter, FilterBarProps } from "./types";

const FilterBar = ({ onFilterChange, filters, onClear }: FilterBarProps) => {
  const { toggles } = useContext<IAuthUser>(AuthUserContext);
  const virtualCardsEnabled = useMemo(
    () => userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]),
    [toggles],
  );

  const guestTravelersEnabled = useMemo(
    () => userHasFeatures(toggles, [featureFlags.TRAVEL_GUEST_TRAVELER]),
    [toggles],
  );

  const advancedMccControlsEnabled = useFlag("release-advanced-card-controls-and-templates");

  const [rawSearch, setRawSearch] = useState(filters.search);

  const handleClear = useCallback(() => {
    setRawSearch("");
    onClear();
  }, [onClear]);

  const debouncedSearchChange = useMemo(
    () =>
      debounce((search: string) => {
        if (!isEqual(filters.search, search)) {
          onFilterChange("search", search);
        }
      }, 400),
    [filters.search, onFilterChange],
  );

  const { data } = useQuery({
    enabled: advancedMccControlsEnabled,
    queryFn: () =>
      wrapRequest({
        url: `/card-templates/v3.0/dropdown-list`,
        method: "GET",
        schema: CardTemplatesListSchema,
      }),
  });

  const cardTemplatesOptions = useMemo(() => {
    return data?.length
      ? data
          .map((template) => ({ label: capitalize(template.name), value: template.ID }))
          .sort((templateA, templateB) => templateA.label.localeCompare(templateB.label))
      : [];
  }, [data]);

  const hasOneTimeCard = useFlag("release-one-time-card");

  return (
    <Container>
      <FiltersContainer>
        <SearchBoxStyled
          {...{
            iconOption: "suffix",
            iconComponent: <SearchIconStyled />,
            value: rawSearch,
            onChange: (e: ChangeEvent<HTMLInputElement>) => {
              setRawSearch(e.target.value);
            },
            onPressEnter: (e: ChangeEvent<HTMLInputElement>) => {
              debouncedSearchChange(e.target.value);
            },
            onBlur: (e: ChangeEvent<HTMLInputElement>) => {
              debouncedSearchChange(e.target.value);
            },
            placeholder: "Search",
            allowClear: false,
          }}
        />
        {virtualCardsEnabled && (
          <CheckboxGroupDropdown<CardFormatFilter>
            {...{
              label: "Card Type",
              onApply: (checkedValues) => {
                if (!isEqual(filters.cardTypes, checkedValues)) {
                  onFilterChange("cardTypes", checkedValues);
                }
              },
              options: [
                { label: "Physical card", value: "physical" },
                { label: "Virtual card", value: "virtual" },
                ...(hasOneTimeCard
                  ? [
                      {
                        label: "One-Time virtual card",
                        value: "singleTransaction" as CardFormatFilter,
                      },
                    ]
                  : []),
              ],
              defaultChecked: filters.cardTypes,
              overlayDataTestID: "dropdown-menu-by-type",
              triggerDataTestID: "dropdown-trigger-by-type",
            }}
          />
        )}
        <CheckboxGroupDropdown<CardStatusFilter>
          {...{
            label: "Card Status",
            onApply: (checkedValues) => {
              if (!isEqual(filters.cardStatuses, checkedValues)) {
                onFilterChange("cardStatuses", checkedValues);
              }
            },
            options: [
              { label: "Active", value: "Open" },
              { label: "Fraud Blocked", value: "FraudBlocked" },
              { label: "Locked", value: "Inactive" },
              { label: "Not Activated", value: "IssuedInactive" },
              ...(hasOneTimeCard
                ? [{ label: "Pending Closure", value: "isPendingClose" as CardStatusFilter }]
                : []),
            ],
            defaultChecked: filters.cardStatuses,
            overlayDataTestID: "dropdown-menu-by-status",
            triggerDataTestID: "dropdown-trigger-by-status",
          }}
        />
        {advancedMccControlsEnabled && (
          <CheckboxGroupDropdown<string>
            {...{
              label: "Card Templates",
              onApply: (checkedValues) => {
                if (!isEqual(filters.templateIds, checkedValues)) {
                  onFilterChange("templateIds", checkedValues as string[]);
                }
              },
              options: [{ label: "No template", value: "null" }, ...cardTemplatesOptions],
              defaultChecked: filters.templateIds,
              overlayDataTestID: "dropdown-menu-by-template",
              triggerDataTestID: "dropdown-trigger-by-template",
            }}
          />
        )}
        {guestTravelersEnabled && (
          <Checkbox
            {...{
              checked: filters.showGuestCards,
              onChange: (e) => {
                if (!isEqual(filters.showGuestCards, e.target.checked)) {
                  onFilterChange("showGuestCards", e.target.checked);
                }
              },
            }}
          >
            Show guest cards
          </Checkbox>
        )}
      </FiltersContainer>
      <ClearFilterButton {...{ type: "link", onClick: handleClear }}>
        Clear all filters & sorting
      </ClearFilterButton>
    </Container>
  );
};

export default FilterBar;
