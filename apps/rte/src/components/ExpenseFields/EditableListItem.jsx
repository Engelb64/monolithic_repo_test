import { useState } from "react";

import { useFlag } from "@core/feature-flags/clients";

import NewListItem from "./NewListItem";
import { NewListItemWithDescription } from "./NewListItemWithDescription";

/* HOC for NewLitItem component that provides its own state for value storing */
const EditableListItem = ({
  onDescriptionChange,
  onChange,
  onTabKeyPress,
  onEnterKeyPress,
  editedRule,
  ...rest
}) => {
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const releaseListItemDescription = useFlag("release-list-item-description");
  const handleChange = (newValue) => {
    setItemName(newValue);
    if (onChange) {
      onChange(newValue);
    }
  };

  const handleDescriptionChange = (newValue) => {
    setItemDescription(newValue);
    onDescriptionChange?.(newValue);
  };

  const handleTabKeyPress = () => {
    if (
      (editedRule.name && editedRule.name !== rest.placeholder) ||
      editedRule.description !== rest.placeholderDescription
    ) {
      return onTabKeyPress?.(editedRule.name, editedRule.description);
    }
    onTabKeyPress?.();
  };

  const handleKeyPress = (e) => {
    e?.preventDefault?.();
    onEnterKeyPress?.(editedRule.name, editedRule.description);
  };

  const NewListItemComponent = releaseListItemDescription
    ? NewListItemWithDescription
    : NewListItem;

  return (
    <NewListItemComponent
      {...rest}
      value={itemName}
      description={itemDescription}
      onChange={handleChange}
      onDescriptionChange={handleDescriptionChange}
      onTabKeyPress={handleTabKeyPress}
      onEnterKeyPress={handleKeyPress}
    />
  );
};

EditableListItem.propTypes = {
  ...NewListItem.propTypes,
};

export default EditableListItem;
