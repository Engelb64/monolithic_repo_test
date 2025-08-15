import { Button } from "@core/ui";

export const getConfirmSaveActions = (
  onCancel: () => void,
  onCreateNewTemplate: () => void,
  onUpdateCards: () => void,
): JSX.Element[] => [
  <Button key="cancel" text="Cancel" size="large" variant="ghost" onClick={onCancel} />,
  <Button
    key="createNewTemplate"
    text="Create new template"
    size="large"
    variant="secondary"
    onClick={onCreateNewTemplate}
  />,
  <Button
    key="updateCards"
    text="Update cards"
    size="large"
    variant="primary"
    onClick={onUpdateCards}
  />,
];
