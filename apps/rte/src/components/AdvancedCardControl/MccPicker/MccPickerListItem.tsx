import { useEffect, useRef, useState, type RefObject } from "react";

import type { MccPickerDict } from "@core/card-templates-sdk";
import type { MCC } from "@core/merchants-sdk";
import {
  Button,
  Icon,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";

const MccName = ({
  name,
  search,
  textRef,
  color,
}: {
  color: string;
  name: string;
  search: string;
  textRef: RefObject<HTMLDivElement>;
}) => {
  if (!search)
    return (
      <Text
        variant="medium"
        color={color}
        weight="bold"
        ref={textRef}
        className="line-clamp-2 text-ellipsis whitespace-normal"
      >
        {name}
      </Text>
    );

  const index = name.toLowerCase().indexOf(search.toLowerCase());
  if (index === -1)
    return (
      <Text
        variant="medium"
        color={color}
        weight="bold"
        ref={textRef}
        className="line-clamp-2 text-ellipsis whitespace-normal"
      >
        {name}
      </Text>
    );

  const firstPart = name.slice(0, index);
  const secondPart = name.slice(index, index + search.length);
  const thirdPart = name.slice(index + search.length);

  return (
    <Text
      variant="medium"
      color={color}
      weight="normal"
      ref={textRef}
      className="line-clamp-2 text-ellipsis whitespace-normal"
    >
      {firstPart}
      <Text variant="medium" color="primary-600" weight="bold" className="inline">
        {secondPart}
      </Text>
      {thirdPart}
    </Text>
  );
};

const TruncatedMccName = ({
  name,
  search,
  color,
}: {
  color: string;
  name: string;
  search: string;
}) => {
  const [isTruncated, setIsTruncated] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (textRef.current) {
      setIsTruncated(textRef.current.scrollHeight > textRef.current.clientHeight);
    }
  }, [name]);

  if (!isTruncated) {
    return <MccName name={name} search={search} textRef={textRef} color={color} />;
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger className="m-0 appearance-none border-none bg-transparent p-0 text-left text-inherit outline-none">
          <MccName name={name} search={search} textRef={textRef} color={color} />
        </TooltipTrigger>
        <TooltipContent>{name}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

const DisabledItemTooltip = ({ text }: { text: string }) => {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" iconName="Info" iconPosition="only" shape="pill" size="small" />
        </TooltipTrigger>
        <TooltipContent>
          <Text variant="subtext" color="text-500">
            {text}
          </Text>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

const MccPickerListItem = ({
  group,
  selectMccGroup,
  unselectMccGroup,
  selectSingleMcc,
  unselectSingleMcc,
  expandGroup,
  collapseGroup,
  column,
  search,
}: {
  collapseGroup: (column: "left" | "right", group: MccPickerDict) => void;
  column: "left" | "right";
  expandGroup: (column: "left" | "right", group: MccPickerDict) => void;
  group: MccPickerDict;
  search: string;
  selectMccGroup: (group: MccPickerDict) => void;
  selectSingleMcc: (mcc: MCC) => void;
  unselectMccGroup: (group: MccPickerDict) => void;
  unselectSingleMcc: (mcc: MCC) => void;
}) => {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {group.expanded ? (
            <button
              onClick={() => collapseGroup(column, group)}
              className="m-0 size-4 border-none bg-transparent p-0 text-inherit outline-none hover:bg-transparent focus:ring-0 active:bg-transparent"
              data-testid="collapse-group"
            >
              <Icon background="transparent" color="text-400" name="ChevronDown" size="small" />
            </button>
          ) : (
            <button
              onClick={() => expandGroup(column, group)}
              className="m-0 size-4 border-none bg-transparent p-0 text-inherit outline-none hover:bg-transparent focus:ring-0 active:bg-transparent"
              data-testid="expand-group"
            >
              <Icon background="transparent" color="text-400" name="ChevronRight" size="small" />
            </button>
          )}
          <Text
            variant="medium"
            color={group.isDisabled ? "text-300" : "text-500"}
            className="font-bold"
          >
            {group.name}
          </Text>
          {group.isDisabled && <DisabledItemTooltip text={group.disabledReason!} />}
        </div>
        {search ? (
          <div className="flex items-center gap-2">
            <Text
              variant="subtext"
              className="font-bold"
              color={group.isDisabled ? "text-300" : "text-400"}
            >
              {`${Object.keys(group.mccs).length} RESULTS`}
            </Text>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Text
              variant="subtext"
              className="font-bold"
              color={group.isDisabled ? "text-300" : "text-400"}
            >
              {`${Object.keys(group.mccs).length} MCCs`}
            </Text>
            <Button
              variant="primary"
              size="small"
              shape="pill"
              iconName={column === "left" ? "Plus" : "Minus"}
              iconPosition="only"
              onClick={() => (column === "left" ? selectMccGroup(group) : unselectMccGroup(group))}
              disabled={group.isDisabled}
              data-testid={column === "left" ? "select-group" : "unselect-group"}
            />
          </div>
        )}
      </div>
      {group.expanded &&
        Object.values(group.mccs).map((mcc) => (
          <div key={mcc.ID} className="flex items-center justify-between pl-6">
            <div className="flex items-center gap-2">
              <div className="h-4 w-[0.125rem] shrink-0 rounded-full bg-neutrals-400" />
              <TruncatedMccName
                search={search}
                name={mcc.name}
                color={mcc.isDisabled ? "text-300" : "text-500"}
              />
              {mcc.isDisabled && <DisabledItemTooltip text={mcc.disabledReason!} />}
            </div>
            <div className="flex min-w-[4rem] items-center justify-end gap-2">
              <Text variant="subtext" color="text-300">
                {mcc.ID}
              </Text>
              <Button
                variant="ghost"
                size="small"
                shape="pill"
                iconName={column === "left" ? "PlusCircle" : "MinusCircle"}
                iconPosition="only"
                onClick={() => (column === "left" ? selectSingleMcc(mcc) : unselectSingleMcc(mcc))}
                disabled={mcc.isDisabled}
                data-testid={column === "left" ? "select-mcc" : "unselect-mcc"}
              />
            </div>
          </div>
        ))}
    </div>
  );
};

export default MccPickerListItem;
