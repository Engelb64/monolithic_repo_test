import { Button, Modal, Text } from "@core/ui";

import EntitiesSection from "./components/EntitiesSection";
import { useEntityTypeText } from "./hooks";
import { useStore } from "./store";

export const RestrictedPermissionsModal = () => {
  const { isOpen, closeModal, restrictedEntities, permittedEntities, onProceed } = useStore();
  const { plural } = useEntityTypeText();

  return (
    <Modal
      title={`Permissions restricted for some ${plural}`}
      actionButtons={[
        <Button
          key="cancel-btn"
          variant="secondary"
          size="large"
          text="Cancel"
          type="button"
          onClick={closeModal}
        />,
        <Button
          key="proceed-btn"
          variant="primary"
          size="large"
          text="Proceed"
          type="button"
          onClick={onProceed}
          disabled={permittedEntities.length === 0}
        />,
      ]}
      open={isOpen}
      closeModal={closeModal}
      className="gap-0 p-6 [&_h2]:!font-semibold"
    >
      <div className="mb-10 mt-4 flex flex-col gap-4">
        <Text color="text-400">
          You do not have the required level of access to perform this action for some {plural} and
          therefore the action will not affect them. Do you wish to proceed anyways?
        </Text>
        {permittedEntities.length > 0 && (
          <EntitiesSection entities={permittedEntities} mode="permitted" />
        )}
        {restrictedEntities.length > 0 && (
          <EntitiesSection entities={restrictedEntities} mode="restricted" />
        )}
      </div>
    </Modal>
  );
};
