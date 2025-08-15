import { Button, Popover, PopoverContent, PopoverTrigger } from "@core/ui";

import threeDotsIcon from "../../../assets/imgs/threeDotsIcon.svg";

type RemoveFilterButtonProps = {
  onClearFilters: () => void;
};

const RemoveFilterButton = ({ onClearFilters }: RemoveFilterButtonProps) => (
  <Popover>
    <PopoverTrigger asChild>
      <button
        className="flex size-6 cursor-pointer items-center justify-center border-none bg-transparent"
        aria-label="Remove filter"
      >
        <img src={threeDotsIcon} alt="Remove filter" width="16" height="4" />
      </button>
    </PopoverTrigger>
    <PopoverContent className="absolute bottom-full mb-2 flex h-12 w-[10.1875rem] items-center justify-center rounded-md border border-slate-200 bg-white shadow-md">
      <div className="flex flex-col">
        <Button
          variant="destructive"
          text="Remove filter"
          iconName="CircleMinus"
          iconPosition="left"
          onClick={() => {
            onClearFilters();
          }}
          className="text-danger-600  inline-flex items-center gap-2 border-none bg-transparent p-2"
        />
      </div>
    </PopoverContent>
  </Popover>
);

export default RemoveFilterButton;
