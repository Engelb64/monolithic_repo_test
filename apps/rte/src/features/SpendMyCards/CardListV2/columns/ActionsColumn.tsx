import { useCallback, useMemo, useState, type ReactElement } from "react";

import { CardBehavior } from "@core/cards-sdk";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Text,
} from "@core/ui";

import type { CardType } from "../../../../common/types";
import { cardStatusCodesEnums as CARD_STATUS } from "../../../../utils";
import type { ActionModalsType } from "../../types";
import { Cell } from "../components/Cell";

type ActionsColumnProps = {
  card: CardType;
  handleOpenActionModal: (modal: ActionModalsType, card: CardType) => void;
};

export const ActionsColumn = ({ card, handleOpenActionModal }: ActionsColumnProps) => {
  const { statusCode, isProvisioning, isAdminLocked, isPendingClose, cardBehavior } = card;
  const [open, setOpen] = useState(false);

  const isDisabled =
    ![
      CARD_STATUS.IssuedInactive,
      CARD_STATUS.FraudBlocked,
      CARD_STATUS.Inactive,
      CARD_STATUS.Open,
    ].includes(statusCode) ||
    isProvisioning ||
    isPendingClose;

  const handleSelect = useCallback(
    (activeModal: ActionModalsType) => {
      handleOpenActionModal(activeModal, card);
    },
    [card, handleOpenActionModal],
  );

  const actions = useMemo(() => {
    const items: ReactElement[] = [];
    if (
      statusCode !== CARD_STATUS.IssuedInactive &&
      cardBehavior !== CardBehavior.singleTransaction
    ) {
      items.push(
        <DropdownMenuItem
          disabled={isAdminLocked}
          key="replace-card"
          className="justify-end"
          asChild
        >
          <button
            className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
            onClick={() => handleSelect("replace")}
          >
            <Text>Replace card</Text>
          </button>
        </DropdownMenuItem>,
      );
    }
    if (statusCode === CARD_STATUS.Inactive) {
      items.push(
        <DropdownMenuItem
          key="unlock-card"
          disabled={isAdminLocked}
          className="justify-end"
          asChild
        >
          <button
            className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
            onClick={() => handleSelect("unlock")}
          >
            <Text>Unlock card</Text>
          </button>
        </DropdownMenuItem>,
      );
    }

    if ([CARD_STATUS.Open, CARD_STATUS.IssuedInactive].includes(statusCode)) {
      items.push(
        <DropdownMenuItem key="lock-card" className="justify-end" asChild>
          <button
            className="m-0 w-full cursor-pointer border-none bg-transparent px-4 py-2 hover:bg-primary-200"
            onClick={() => handleSelect("lock")}
          >
            <Text color="danger-600">Lock card</Text>
          </button>
        </DropdownMenuItem>,
      );
    }
    return items;
  }, [handleSelect, isAdminLocked, statusCode, cardBehavior]);

  return (
    <Cell className="inline-flex">
      <DropdownMenu dir="rtl" open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger disabled={isDisabled || !actions.length} asChild>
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
    </Cell>
  );
};
