import { Button } from "@core/ui-legacy";

import type { ActionButton } from "./types";

type ActionButtonsProps = {
  cardActions: ActionButton[];
};

const ActionButtons = ({ cardActions }: ActionButtonsProps) => (
  <>
    {cardActions.map((action) => (
      <Button
        {...{
          id: action.key,
          key: action.key,
          type: action.type,
          disabled: action.disabled,
          onClick: action.onClick,
          size: "large",
          "data-testid": action.key,
        }}
      >
        {action.title}
      </Button>
    ))}
  </>
);

export default ActionButtons;
