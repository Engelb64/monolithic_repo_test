import { useCallback, useState, type ChangeEvent, type KeyboardEvent } from "react";

import { Input, Text } from "@core/ui";

import PenLineIcon from "../../../assets/imgs/pen-line.svg?react";
import { ROLE_PAGE_MODES } from "../constants";
import { useRolePageContext } from "../context";
import { useIsPageDisabled, useIsWizardDisabled } from "../hooks";

type RoleNameInputMode = "view" | "edit";

const RoleNameInput = () => {
  const pageMode = useRolePageContext((state) => state.mode);
  const isWizardDisabled = useIsWizardDisabled();
  const isPageDisabled = useIsPageDisabled();
  const value = useRolePageContext((state) => state.current.name);
  const error = useRolePageContext((state) => state.errors.name);
  const setRoleName = useRolePageContext((state) => state.setRoleName);

  const [inputMode, setInputMode] = useState<RoleNameInputMode>(() => {
    if (pageMode === ROLE_PAGE_MODES.CREATE && !value) {
      return "edit";
    }

    return "view";
  });

  const handleValueChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      setRoleName(e.target.value);
    },
    [setRoleName],
  );

  const handleToggleMode = useCallback(() => {
    if (pageMode === ROLE_PAGE_MODES.VIEW || error) {
      return;
    }

    const trimmedValue = value?.trim() ?? "";
    setRoleName(trimmedValue);

    if (trimmedValue.length === 0) {
      return;
    }

    setInputMode((prevMode) => (prevMode === "edit" ? "view" : "edit"));
  }, [error, pageMode, setRoleName, value]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter") {
        handleToggleMode();
      }
    },
    [handleToggleMode],
  );

  if (!isWizardDisabled && inputMode === "edit") {
    return (
      <div className="w-full">
        <Input
          className="border-0 p-0 text-2xl font-semibold"
          placeholder="New role"
          value={value}
          onChange={handleValueChange}
          autoFocus
          onBlur={handleToggleMode}
          onSubmit={handleToggleMode}
          onKeyDown={handleKeyDown}
        />
        {error && (
          <Text className="absolute leading-5 text-[#AF2712]" variant="subtext" weight="light">
            {error}
          </Text>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Text variant="h1" weight="bold" className="whitespace-pre-wrap">
        {value}
      </Text>
      {!isWizardDisabled && inputMode === "view" && (
        <button
          className="flex size-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0"
          onClick={handleToggleMode}
          disabled={isPageDisabled}
        >
          <PenLineIcon
            className={`size-[1.125rem] text-primary-500 ${isPageDisabled ? "opacity-30" : ""}`}
          />
        </button>
      )}
    </div>
  );
};

export default RoleNameInput;
