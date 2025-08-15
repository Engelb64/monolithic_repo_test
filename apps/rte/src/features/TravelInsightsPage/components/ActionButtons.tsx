import { Button } from "@core/ui";

type ActionButtonsProps = {
  customViewDidChange: boolean;
  dateRangeChanged: boolean;
  defaultViewDidChange: boolean;
  handleResetFilters: () => void;
  handleSave: () => Promise<void>;
  handleSaveNewClick: () => void;
  isDefaultView: boolean;
};

const ActionButtons = ({
  isDefaultView,
  defaultViewDidChange,
  customViewDidChange,
  handleResetFilters,
  handleSaveNewClick,
  handleSave,
  dateRangeChanged,
}: ActionButtonsProps) => {
  if (isDefaultView && !defaultViewDidChange && !dateRangeChanged) return null;
  if (!isDefaultView && !customViewDidChange) return null;

  return (
    <div className="flex items-start gap-2">
      <Button
        size="large"
        text="Reset filters"
        variant={isDefaultView ? "secondary" : "ghost"}
        onClick={handleResetFilters}
      />
      <Button
        size="large"
        text="Save as new"
        variant={isDefaultView ? "primary" : "secondary"}
        onClick={handleSaveNewClick}
      />
      {!isDefaultView && <Button size="large" text="Save" variant="primary" onClick={handleSave} />}
    </div>
  );
};

export default ActionButtons;
