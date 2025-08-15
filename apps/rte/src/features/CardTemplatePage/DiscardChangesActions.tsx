import { Button } from "@core/ui";

export const getDiscardChangesActions = (
  onCancel: () => void,
  onDiscard: () => void,
): JSX.Element[] => [
  <Button
    key="cancel"
    text="Cancel"
    size="large"
    variant="secondary"
    shape="rectangular"
    onClick={onCancel}
  />,
  <Button
    key="discard"
    text="Discard changes"
    size="large"
    variant="destructive"
    shape="rectangular"
    onClick={onDiscard}
  />,
];
