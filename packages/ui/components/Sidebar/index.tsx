import { cn } from "../../lib/utils";
import { Button } from "../Button";
import { ScrollArea } from "../ScrollArea";
import { Separator } from "../Separator";
import { Text, type Variant as TextVariant } from "../Text";
import { Drawer, DrawerClose, DrawerContent, DrawerFooter, DrawerHeader } from "./drawer";
import { StepIndicator } from "./SeptIndicator";
import { useFocusOutHandler } from "./useFocusOutHandler";

export type SidebarProps = {
  onClose: () => void;
  open: boolean;
  actionButtons?: React.ReactElement[];
  children?: React.ReactNode;
  className?: string;
  currentStep?: number;
  description?: string;
  descriptionColor?: string;
  hideSeparator?: boolean;
  steps?: string[];
  title?: string;
  titleType?: TextVariant;
};

export const Sidebar = ({
  title,
  titleType = "h1",
  description,
  descriptionColor = "text-500",
  children,
  steps = [],
  currentStep = 0,
  actionButtons,
  open,
  onClose,
  hideSeparator,
  className,
}: SidebarProps) => {
  const hasSteps = !!steps.length;
  const getContainerRef = useFocusOutHandler();

  return (
    <Drawer direction="right" open={open}>
      <DrawerContent className={cn("max-h-screen max-w-[38.13rem] px-10 pt-10", className)}>
        <DrawerHeader>
          <div className="flex items-center justify-between">
            {hasSteps ? (
              <div id="stepIndicator" className="flex-1">
                <StepIndicator currentStep={currentStep} steps={steps} />
              </div>
            ) : (
              <Text variant={titleType} color="text-500" className="flex-1">
                {title}
              </Text>
            )}
            <DrawerClose asChild>
              <Button
                variant="secondary"
                size="medium"
                shape="circle"
                iconName="X"
                iconPosition="only"
                onClick={onClose}
                aria-label="Close"
              />
            </DrawerClose>
          </div>
        </DrawerHeader>
        <div className="flex flex-col space-y-[1.125rem] overflow-hidden pt-[1.125rem]">
          {hasSteps && (
            <Text variant={titleType} color="text-500">
              {title}
            </Text>
          )}
          {description && (
            <div>
              {description.split("\n").map((line) => (
                <Text color={descriptionColor} key={line}>
                  {line}
                </Text>
              ))}
            </div>
          )}
          <ScrollArea>{children}</ScrollArea>
        </div>
        <DrawerFooter className="flex flex-col">
          {hideSeparator ? null : <Separator color="neutrals-200" />}
          <div className="flex justify-between space-x-2 py-4">{actionButtons}</div>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
};

export default Sidebar;
