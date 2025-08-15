import { useCallback, useMemo, useState } from "react";
import type { CheckboxValueType } from "antd/lib/checkbox/Group";

import { useFlag } from "@core/feature-flags/clients";
import { Checkbox } from "@core/ui";
import { Dropdown } from "@core/ui-legacy";
import { generateRandomString } from "@core/ui-legacy/utils";

import {
  ActionsContainer,
  ButtonStyled,
  CheckboxGroupStyled,
  DividerStyled,
  IconStyled,
  MenuStyled,
  TriggerStyled,
} from "./styles";
import type { CheckboxGroupDropdownProps, OverlayProps } from "./types";

const Overlay = <T extends CheckboxValueType>({
  onApply,
  options,
  defaultChecked,
  dataTestID,
}: OverlayProps<T>) => {
  const [checkedList, setCheckedList] = useState(defaultChecked);
  const hasOneTimeCards = useFlag("release-one-time-card");
  const handleClear = useCallback(() => {
    onApply([]);
  }, [onApply]);

  const handleApply = useCallback(() => {
    onApply(checkedList);
  }, [checkedList, onApply]);

  return (
    <MenuStyled
      className={hasOneTimeCards ? "flex flex-col [&_svg]:fill-none" : ""}
      {...{ "data-testid": dataTestID }}
    >
      {hasOneTimeCards ? (
        options.map((option) => {
          const isChecked = checkedList.includes(option.value);
          return (
            <div key={option.label} className={`px-4 py-2 ${isChecked && "bg-[#F0F5FE]"}`}>
              <Checkbox
                label={option.label}
                value={String(option.value)}
                checked={isChecked}
                className="cursor-pointer"
                onCheckedChange={(value) => {
                  if (value) {
                    return setCheckedList((values) => [...values, option.value] as T[]);
                  }
                  return setCheckedList(
                    (values) => values.filter((val) => val !== option.value) as T[],
                  );
                }}
              />
            </div>
          );
        })
      ) : (
        <CheckboxGroupStyled
          options={options}
          value={checkedList}
          onChange={(values) => setCheckedList(values as T[])}
        />
      )}
      <DividerStyled />
      <ActionsContainer>
        <ButtonStyled {...{ type: "quaternary", onClick: handleClear }}>Clear</ButtonStyled>
        <ButtonStyled {...{ type: "primary", onClick: handleApply }}>Apply</ButtonStyled>
      </ActionsContainer>
    </MenuStyled>
  );
};

const CheckboxGroupDropdown = <T extends CheckboxValueType = string>({
  label,
  onApply,
  options,
  defaultChecked = [],
  overlayDataTestID,
  triggerDataTestID,
}: CheckboxGroupDropdownProps<T>) => {
  const [isVisible, setIsVisible] = useState(false);
  const [overlayKey, setOverlayKey] = useState(() => generateRandomString());

  const handleVisibilityChange = useCallback(
    (newIsVisible: boolean) => {
      setIsVisible(newIsVisible);
      if (isVisible !== newIsVisible && newIsVisible) {
        setOverlayKey(generateRandomString());
      }
    },
    [isVisible],
  );

  const handleApply = useCallback(
    (checkedValues: T[]) => {
      setIsVisible(false);
      onApply(checkedValues);
    },
    [onApply],
  );

  const displayLabel = useMemo(() => {
    if (defaultChecked.length === 0) {
      return label;
    }

    return `${label} (${defaultChecked.length})`;
  }, [defaultChecked.length, label]);

  return (
    <Dropdown
      {...{
        overlay: (
          <Overlay
            {...{
              key: overlayKey,
              defaultChecked,
              options,
              onApply: handleApply,
              dataTestID: overlayDataTestID,
            }}
          />
        ),
        trigger: ["click"],
        visible: isVisible,
        onVisibleChange: handleVisibilityChange,
        getPopupContainer: (triggerNode) => triggerNode.parentNode as HTMLElement,
      }}
    >
      <TriggerStyled
        {...{
          hasDefaultChecked: defaultChecked.length > 0,
          "data-testid": triggerDataTestID,
        }}
      >
        {displayLabel} <IconStyled {...{ type: "down", dropdownVisible: isVisible }} />
      </TriggerStyled>
    </Dropdown>
  );
};

export default CheckboxGroupDropdown;
