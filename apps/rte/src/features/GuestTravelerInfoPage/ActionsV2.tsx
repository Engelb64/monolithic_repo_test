import { useCallback, useMemo, useState, type ReactElement } from "react";

import { useFlag } from "@core/feature-flags/clients";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Text,
} from "@core/ui";

import { cardStatusCodesEnums } from "../../utils";
import { ActionsEnum, type ActionDropdownProps } from "./types";

export const ActionsV2 = ({
  handleActionClick,
  card,
  isUserFM,
  hasAdminLockAbility,
}: ActionDropdownProps & { hasAdminLockAbility: boolean }) => {
  const { statusCode, isProvisioning, isAdminLocked, isPendingClose } = card;
  const [open, setOpen] = useState(false);
  const hasAdminLock = useFlag("release-admin-lock");
  const hasScheduledCardClosure = useFlag("release-scheduled-card-closure");
  const hasScheduledCardLimits = useFlag("release-scheduled-card-limits");
  const hasScheduledCardLock = useFlag("release-scheduled-card-lock");

  const showCardControlsSidebar =
    hasScheduledCardClosure || hasScheduledCardLimits || hasScheduledCardLock;

  const isDisabled = isProvisioning || isPendingClose;

  const handleMenuItemClick = useCallback(
    (actionType: ActionsEnum) => {
      handleActionClick(card, null, actionType);
      setOpen(false);
    },
    [card, handleActionClick],
  );

  const isLockUnlockVisible = statusCode !== cardStatusCodesEnums.FraudBlocked;

  const actions = useMemo(() => {
    const items: ReactElement[] = [];

    if (isLockUnlockVisible && statusCode === cardStatusCodesEnums.Inactive) {
      if (hasAdminLockAbility && hasAdminLock) {
        items.push(
          <DropdownMenuItem disabled={isDisabled} key="edit-lock" className="justify-end" asChild>
            <button
              className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
              onClick={() => handleMenuItemClick(ActionsEnum.editLock)}
            >
              <Text>Edit lock</Text>
            </button>
          </DropdownMenuItem>,
        );
      }
      items.push(
        <DropdownMenuItem
          key="unlock-card"
          disabled={(!isUserFM && isAdminLocked) || isDisabled}
          className="justify-end"
          asChild
        >
          <button
            className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
            onClick={() => handleMenuItemClick(ActionsEnum.unlockCard)}
          >
            <Text>Unlock card</Text>
          </button>
        </DropdownMenuItem>,
      );
    }

    if (isLockUnlockVisible && statusCode !== cardStatusCodesEnums.Inactive) {
      items.push(
        <DropdownMenuItem disabled={isDisabled} key="lock-card" className="justify-end" asChild>
          <button
            className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
            onClick={() => handleMenuItemClick(ActionsEnum.lockCard)}
          >
            <Text>Lock card</Text>
          </button>
        </DropdownMenuItem>,
      );
    }

    if (isUserFM) {
      items.push(
        <DropdownMenuItem disabled={isDisabled} key="replace-card" className="justify-end" asChild>
          <button
            className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
            onClick={() => handleMenuItemClick(ActionsEnum.replaceCard)}
          >
            <Text>Replace card</Text>
          </button>
        </DropdownMenuItem>,
      );
    }

    items.push(
      <DropdownMenuItem
        key="close-card"
        disabled={(!isUserFM && isAdminLocked) || isDisabled}
        className="justify-end"
        asChild
      >
        <button
          className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
          onClick={() => handleMenuItemClick(ActionsEnum.closeCard)}
        >
          <Text color="danger-600">Close card</Text>
        </button>
      </DropdownMenuItem>,
    );

    return items;
  }, [
    handleMenuItemClick,
    hasAdminLock,
    hasAdminLockAbility,
    isAdminLocked,
    isDisabled,
    isLockUnlockVisible,
    isUserFM,
    statusCode,
  ]);

  return (
    <div className="ml-auto flex items-start justify-center gap-2">
      {isUserFM &&
        (showCardControlsSidebar ? (
          <Button
            variant="secondary"
            disabled={isDisabled}
            onClick={() => {
              handleMenuItemClick(ActionsEnum.editCard);
            }}
            text="Edit card"
          />
        ) : (
          <Button
            variant="secondary"
            disabled={isDisabled}
            onClick={() => {
              handleMenuItemClick(ActionsEnum.adjustLimit);
            }}
            text="Adjust limit"
          />
        ))}
      <DropdownMenu dir="rtl" open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger disabled={isDisabled} asChild>
          <Button
            variant="ghost"
            shape="pill"
            iconName="Ellipsis"
            iconPosition="only"
            size="medium"
            aria-label="More options"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-40 px-0 py-3">{actions}</DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
