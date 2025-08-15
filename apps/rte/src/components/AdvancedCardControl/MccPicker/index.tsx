import { useCallback, useEffect, useMemo, useState } from "react";

import {
  getParentGroupsForMccs,
  type CardMerchantRules,
  type MccPickerDict,
  type MerchantLimitRule,
  type MerchantRestrictionRule,
  type SelectedMccGroup,
} from "@core/card-templates-sdk";
import { CardBehavior, type TCardBehavior } from "@core/cards-sdk";
import { MCCGroups, type MCC, type MCCGroup, type ValidMCC } from "@core/merchants-sdk";
import {
  Button,
  Dropdown,
  Icon,
  Input,
  Modal,
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type DropdownOption,
} from "@core/ui";
import { cn } from "@core/ui/lib/utils";

import EmptyStateImg from "../../../assets/imgs/empty-box.svg";
import { numberToOrdinalWord } from "../../../utils";
import { showSuccessToast } from "../../Toast";
import { CardLimitInput } from "../CardLimitInput";
import { useValidation } from "./hooks/useValidation";
import MccPickerListItem from "./MccPickerListItem";

const NoResultsBanner = ({ text, className }: { className: string; text: string }) => (
  <div className={cn("flex flex-col items-center justify-center gap-2", className)}>
    <img src={EmptyStateImg} alt={text} />
    <Text variant="medium" color="text-400" className="font-bold">
      {text}
    </Text>
  </div>
);

const calcMccsCount = (groups: MccPickerDict[]) =>
  groups.reduce((acc, group) => acc + group.mccs.length, 0);

const getConflictMessage = (type: "mccGroup" | "mcc", index: number) => {
  return `This ${
    type === "mccGroup" ? "MCC group" : "MCC"
  } cannot be selected due to conflict with the ${numberToOrdinalWord(index + 1)} rule.`;
};

const processMccs = (mcc, disabledMccs) => {
  const mccAdditionalFields: { disabledReason?: string; isDisabled?: boolean } = {};
  if (disabledMccs.has(mcc.ID)) {
    mccAdditionalFields.isDisabled = true;
    mccAdditionalFields.disabledReason = disabledMccs.get(mcc.ID);
  }
  return { ...mcc, ...mccAdditionalFields };
};

const LimitInputLegend = () => (
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger asChild>
        <span>
          <Icon
            name="CircleHelp"
            customSize={{ container: "h-[0.875rem] w-[0.875rem]", icon: 14 }}
            color="neutrals-400"
            background="transparent"
          />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[22rem] text-wrap px-4 py-2 text-left" align="center">
        <Text variant="subtext">
          This is a shared card limit across all MCCs in a group if a group has been selected.
        </Text>
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
);

export const MccPicker = ({
  mccGroups,
  rule,
  open,
  closeModal,
  createRule,
  updateSelectedRule,
  frequency,
  cardBehavior,
  templateTotalCardLimit,
  merchantRules,
  limitRuleIndex,
}: {
  cardBehavior: TCardBehavior;
  closeModal: () => void;
  frequency: string;
  mccGroups: MCCGroup[];
  merchantRules: CardMerchantRules;
  open: boolean;
  createRule?: (rule: MerchantLimitRule | MerchantRestrictionRule) => void;
  limitRuleIndex?: number;
  rule?: MerchantLimitRule | MerchantRestrictionRule;
  templateTotalCardLimit?: number;
  updateSelectedRule?: (rule: MerchantLimitRule | MerchantRestrictionRule) => void;
}) => {
  const isEditMode = !!rule;
  const [search, setSearch] = useState("");
  const { errors, validateFields } = useValidation();
  const [totalCardLimit, setTotalCardLimit] = useState<number | undefined>(
    (rule as MerchantLimitRule)?.cardLimit ?? undefined,
  );
  const [maxDailyLimit, setMaxDailyLimit] = useState<number | undefined>(
    (rule as MerchantLimitRule)?.dailyLimit ?? undefined,
  );
  const [singleTransactionLimit, setSingleTransactionLimit] = useState<number | undefined>(
    (rule as MerchantLimitRule)?.transactionLimit ?? undefined,
  );
  const areRestrictOptionsDisabled =
    (!rule && !!merchantRules.restrict) ||
    (!!rule && rule.controlType === "spendingLimit" && !!merchantRules.restrict);
  const controlTypeOptions: DropdownOption[] = [
    { value: "deny", label: "Block", isDisabled: areRestrictOptionsDisabled },
    { value: "allow", label: "Allow", isDisabled: areRestrictOptionsDisabled },
    { value: "spendingLimit", label: "Set limit" },
  ];
  const calcSelectedControlType = useCallback(() => {
    if (isEditMode) {
      return controlTypeOptions.find((option) => option?.value === rule?.controlType);
    }
    if (areRestrictOptionsDisabled) {
      return controlTypeOptions.find((option) => option?.value === "spendingLimit");
    }
    return controlTypeOptions.find((option) => option?.value === "deny");
  }, [areRestrictOptionsDisabled, controlTypeOptions, isEditMode, rule]);
  const [selectedControlType, setSelectedControlType] = useState(calcSelectedControlType);
  const mccGroupsWithMccsArray: MccPickerDict[] = useMemo(() => {
    return mccGroups.map(
      (group) => ({ ...group, mccs: Object.values(group.mccs) }) as MccPickerDict,
    );
  }, [mccGroups]);
  const blockMccGroupsAndMccsIfConflict = useCallback(
    ({
      disabledMccGroups,
      disabledMccs,
      iteratedRule,
      ruleIndex,
    }: {
      disabledMccGroups: Map<string, string>;
      disabledMccs: Map<string, string>;
      iteratedRule: MerchantLimitRule | MerchantRestrictionRule;
      ruleIndex: number;
    }) => {
      const blockingType = iteratedRule.controlType === "allow" ? "unselected" : "selected";
      const currentRuleIndex =
        iteratedRule.controlType === "spendingLimit" ? ruleIndex + 1 : ruleIndex;
      const restrictMccGroupsSet = new Set(iteratedRule.mccGroups.map((group) => group.ID));
      const restrictMccsSet = new Set(iteratedRule.mccs);

      if (blockingType === "selected") {
        mccGroupsWithMccsArray
          .filter((group) => restrictMccGroupsSet.has(group.ID))
          .forEach((restrictedGroup) => {
            disabledMccGroups.set(
              restrictedGroup.ID,
              getConflictMessage("mccGroup", currentRuleIndex),
            );
            restrictedGroup.mccs.forEach((mcc) => {
              disabledMccs.set(mcc.ID, getConflictMessage("mcc", currentRuleIndex));
            });
          });

        getParentGroupsForMccs(iteratedRule.mccs).forEach((restrictedGroup) => {
          disabledMccGroups.set(
            restrictedGroup.ID,
            getConflictMessage("mccGroup", currentRuleIndex),
          );
        });

        iteratedRule.mccs.forEach((mcc) => {
          disabledMccs.set(mcc, getConflictMessage("mcc", currentRuleIndex));
        });
      } else if (blockingType === "unselected") {
        mccGroupsWithMccsArray
          .filter((group) => !restrictMccGroupsSet.has(group.ID))
          .forEach((restrictedGroup) => {
            disabledMccGroups.set(
              restrictedGroup.ID,
              getConflictMessage("mccGroup", currentRuleIndex),
            );
            restrictedGroup.mccs.forEach((mcc) => {
              disabledMccs.set(mcc.ID, getConflictMessage("mcc", currentRuleIndex));
            });
          });

        getParentGroupsForMccs(iteratedRule.mccs).forEach((restrictedGroup) => {
          disabledMccGroups.set(
            restrictedGroup.ID,
            getConflictMessage("mccGroup", currentRuleIndex),
          );
        });

        mccGroupsWithMccsArray
          .flatMap((group) => group.mccs)
          .filter((mcc) => !restrictMccsSet.has(mcc.ID))
          .forEach((mcc) => {
            disabledMccs.set(mcc.ID, getConflictMessage("mcc", currentRuleIndex));
          });
      }
    },
    [mccGroupsWithMccsArray],
  );
  const [initialLeftColContent, initialRightColContent] = useMemo(() => {
    if (!open) return [[], []];

    const leftCol: MccPickerDict[] = [];
    const rightCol: MccPickerDict[] = [];
    let selectedMccGroupsById = new Map<string, SelectedMccGroup>(
      rule?.mccGroups?.map((group) => [group.ID, group]),
    );
    let selectedMccsMap = new Map<ValidMCC, ValidMCC>(rule?.mccs?.map((mcc) => [mcc, mcc]));

    const disabledMccGroups = new Map();
    const disabledMccs = new Map();

    if (selectedControlType?.value === "spendingLimit") {
      if (merchantRules?.restrict) {
        blockMccGroupsAndMccsIfConflict({
          disabledMccGroups,
          disabledMccs,
          iteratedRule: merchantRules.restrict,
          ruleIndex: 0,
        });
      }

      merchantRules.limit?.forEach((item, index) => {
        if (isEditMode && index === limitRuleIndex) return;

        blockMccGroupsAndMccsIfConflict({
          disabledMccGroups,
          disabledMccs,
          iteratedRule: item,
          ruleIndex: index,
        });
      });
    } else {
      if (
        !isEditMode &&
        selectedControlType?.value === "allow" &&
        !merchantRules?.restrict &&
        merchantRules?.limit?.length
      ) {
        // Pre-populate allow rule choise
        // If mccs from some limit rules add up to all mccs of particular group, select the group instead of individual mccs
        const mccsSet = new Set<ValidMCC>();
        merchantRules.limit.forEach((item) => {
          item.mccs.forEach((mcc) => mccsSet.add(mcc));
        });
        const mccGroupsArray = mccGroupsWithMccsArray.filter((group) =>
          group.mccs.every((mcc) => mccsSet.has(mcc.ID)),
        );
        mccGroupsArray.forEach((group) => {
          group.mccs.forEach((mcc) => mccsSet.delete(mcc.ID));
        });

        selectedMccGroupsById = new Map(mccGroupsArray.map((group) => [group.ID, group]));
        merchantRules.limit.forEach((item) => {
          item.mccGroups.forEach((group) => {
            selectedMccGroupsById.set(group.ID, { ID: group.ID, code: group.code });
          });
        });
        selectedMccsMap = new Map([...mccsSet].map((mcc) => [mcc, mcc]));
      }

      merchantRules.limit?.forEach((item, index) => {
        blockMccGroupsAndMccsIfConflict({
          disabledMccGroups,
          disabledMccs,
          iteratedRule: item,
          ruleIndex: index,
        });
      });
    }

    mccGroupsWithMccsArray
      .map((group) => {
        return { ...group, mccs: group.mccs.map((mcc) => processMccs(mcc, disabledMccs)) };
      })
      .forEach((group) => {
        const groupAdditionalFields: { disabledReason?: string; isDisabled?: boolean } = {};
        if (disabledMccGroups.has(group.ID)) {
          groupAdditionalFields.isDisabled = true;
          groupAdditionalFields.disabledReason = disabledMccGroups.get(group.ID);
        }

        if (selectedMccGroupsById.has(group.ID)) {
          rightCol.push({ ...group, expanded: false, ...groupAdditionalFields });
        } else if (selectedMccsMap.size > 0) {
          const mccs = group?.mccs?.filter((mcc) => selectedMccsMap.has(mcc.ID));
          if (mccs.length > 0) {
            rightCol.push({ ...group, mccs, expanded: false, ...groupAdditionalFields });
            leftCol.push({
              ...group,
              mccs: group.mccs.filter((mcc) => !selectedMccsMap.has(mcc.ID)),
              expanded: false,
              ...groupAdditionalFields,
            });
          } else {
            leftCol.push({ ...group, expanded: false, ...groupAdditionalFields });
          }
        } else {
          leftCol.push({ ...group, expanded: false, ...groupAdditionalFields });
        }
      });

    return [leftCol, rightCol];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedControlType?.value, open]);
  const [leftColContent, setLeftColContent] = useState(initialLeftColContent);
  const [rightColContent, setRightColContent] = useState(initialRightColContent);

  useEffect(() => {
    if (!open) return;

    setLeftColContent(initialLeftColContent);
    setRightColContent(initialRightColContent);
  }, [open, initialLeftColContent, initialRightColContent]);

  useEffect(() => {
    if (!open) return;

    setSelectedControlType(calcSelectedControlType);
    setTotalCardLimit((rule as MerchantLimitRule)?.cardLimit ?? undefined);
    setMaxDailyLimit((rule as MerchantLimitRule)?.dailyLimit ?? undefined);
    setSingleTransactionLimit((rule as MerchantLimitRule)?.transactionLimit ?? undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const resetAndCloseModal = () => {
    setSearch("");
    setLeftColContent(initialLeftColContent);
    setRightColContent(initialRightColContent);
    closeModal();
  };

  const selectMccGroup = (group: MccPickerDict) => {
    setLeftColContent((prev) => prev?.filter((item) => item.ID !== group.ID));
    setRightColContent((prev) => {
      if (prev.some((item) => item.ID === group.ID)) {
        return [
          ...prev.filter((item) => item.ID !== group.ID),
          {
            ...mccGroupsWithMccsArray.find((item) => item.ID === group.ID),
            expanded: group.expanded,
          } as MccPickerDict,
        ];
      }
      return [...prev, group];
    });
  };
  // eslint-disable-next-line function-name/starts-with-verb
  const unselectMccGroup = (group: MccPickerDict) => {
    setRightColContent((prev) => prev?.filter((item) => item.ID !== group.ID));
    setLeftColContent((prev) => {
      if (prev.some((item) => item.ID === group.ID)) {
        return [
          ...prev.filter((item) => item.ID !== group.ID),
          {
            ...mccGroupsWithMccsArray.find((item) => item.ID === group.ID),
            expanded: group.expanded,
          } as MccPickerDict,
        ];
      }
      return [...prev, group];
    });
  };
  const selectSingleMcc = (mcc: MCC) => {
    const group = leftColContent.find((parent) => parent.mccs.find((item) => mcc.ID === item.ID));
    if (group) {
      if (group.mccs.length === 1) {
        setLeftColContent((prev) => prev.filter((item) => item.ID !== group.ID));
      } else {
        setLeftColContent((prev) =>
          prev.map((parent) => {
            if (parent.ID === group.ID) {
              const mccs = group.mccs.filter((item) => mcc.ID !== item.ID);
              return { ...parent, mccs };
            }
            return parent;
          }),
        );
      }

      if (rightColContent.some((item) => item.ID === group.ID)) {
        setRightColContent((prev) =>
          prev.map((item) => {
            if (item.ID === group.ID) {
              return {
                ...item,
                mccs: [...item.mccs, mcc].sort((val1, val2) => Number(val1.ID) - Number(val2.ID)),
              };
            }
            return item;
          }),
        );
      } else {
        setRightColContent((prev) => [...prev, { ...group, mccs: [mcc] }]);
      }
    }
  };
  // eslint-disable-next-line function-name/starts-with-verb
  const unselectSingleMcc = (mcc: MCC) => {
    const group = rightColContent.find((parent) => parent.mccs.find((item) => mcc.ID === item.ID));
    if (group) {
      if (group.mccs.length === 1) {
        setRightColContent((prev) => prev.filter((item) => item.ID !== group.ID));
      } else {
        setRightColContent((prev) =>
          prev.map((parent) => {
            if (parent.ID === group.ID) {
              const mccs = group.mccs.filter((item) => mcc.ID !== item.ID);
              return { ...parent, mccs };
            }
            return parent;
          }),
        );
      }

      if (leftColContent.some((item) => item.ID === group.ID)) {
        setLeftColContent((prev) =>
          prev.map((item) => {
            if (item.ID === group.ID) {
              return {
                ...item,
                mccs: [...item.mccs, mcc].sort((val1, val2) => Number(val1.ID) - Number(val2.ID)),
              };
            }
            return item;
          }),
        );
      } else {
        setLeftColContent((prev) => [...prev, { ...group, mccs: [mcc] }]);
      }
    }
  };
  const expandGroup = (column: "left" | "right", group: MccPickerDict) => {
    const method = column === "left" ? setLeftColContent : setRightColContent;
    method((prev) =>
      prev.map((item) => (item.ID === group.ID ? { ...item, expanded: true } : item)),
    );
  };
  const collapseGroup = (column: "left" | "right", group: MccPickerDict) => {
    const method = column === "left" ? setLeftColContent : setRightColContent;
    method((prev) =>
      prev.map((item) => (item.ID === group.ID ? { ...item, expanded: false } : item)),
    );
  };

  let leftColSearchResults: MccPickerDict[] | null = null;
  let rightColSearchResults: MccPickerDict[] | null = null;
  if (search) {
    leftColSearchResults = leftColContent
      .map((group) => {
        return {
          ...group,
          mccs: group.mccs.filter((mcc) => mcc.name.toLowerCase().includes(search.toLowerCase())),
        };
      })
      .filter((group) => group.mccs.length);
    rightColSearchResults = rightColContent
      .map((group) => {
        return {
          ...group,
          mccs: group.mccs.filter((mcc) => mcc.name.toLowerCase().includes(search.toLowerCase())),
        };
      })
      .filter((group) => group.mccs.length);
  }

  const onSubmitClick = () => {
    if (
      validateFields({
        totalCardLimit,
        maxDailyLimit,
        singleTransactionLimit,
        templateTotalCardLimit,
        controlType: selectedControlType?.value ?? undefined,
      })
    ) {
      const ruleMccGroups: SelectedMccGroup[] = [];
      const ruleMccs: ValidMCC[] = [];
      rightColContent.forEach((group) => {
        if (group.mccs.length === Object.keys(MCCGroups[group.code].mccs).length) {
          ruleMccGroups.push({ ID: group.ID, code: group.code });
        } else {
          ruleMccs.push(...group.mccs.map((mcc) => mcc.ID));
        }
      });
      const newRule: MerchantLimitRule | MerchantRestrictionRule =
        selectedControlType!.value === "spendingLimit"
          ? {
              controlType: selectedControlType!.value as MerchantLimitRule["controlType"],
              mccGroups: ruleMccGroups,
              mccs: ruleMccs,
              cardLimit: totalCardLimit!,
              dailyLimit: maxDailyLimit && frequency !== "daily" ? maxDailyLimit : undefined,
              transactionLimit: singleTransactionLimit,
            }
          : {
              controlType: selectedControlType!.value as MerchantRestrictionRule["controlType"],
              mccGroups: ruleMccGroups,
              mccs: ruleMccs,
            };

      resetAndCloseModal();
      if (isEditMode) {
        updateSelectedRule!(newRule);
      } else {
        createRule!(newRule);
      }
    }
  };

  const searchOnKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setSearch("");
    }
  };

  const onControlTypeChange = (newOption: DropdownOption) => {
    if (
      selectedControlType?.value === "spendingLimit" &&
      newOption?.value &&
      ["allow", "deny"].includes(newOption.value)
    ) {
      showSuccessToast("Switching rule type will reset current selections", "primary-500");
    }
    setSelectedControlType(newOption);
    setTotalCardLimit(undefined);
    setMaxDailyLimit(undefined);
    setSingleTransactionLimit(undefined);
  };

  return (
    <Modal
      title="Add Merchant Rule"
      open={open}
      closeModal={closeModal}
      height="auto"
      width="auto"
      className="w-[57.375rem] max-w-[57.375rem]"
      closeOnClickOutside={false}
      actionButtons={[
        <Popover key="cancel">
          <PopoverTrigger asChild>
            <Button variant="secondary" shape="rectangular" size="large" text="Cancel" />
          </PopoverTrigger>
          <PopoverContent sideOffset={2}>
            <div className="flex flex-col gap-3">
              <Text variant="h2" color="primary-600">
                Discard changes?
              </Text>
              <Text variant="body" color="primary-600">
                All changes that you’ve made will not be saved.
              </Text>
              <div className="flex justify-end gap-2">
                <PopoverClose asChild>
                  <Button variant="secondary" shape="rectangular" size="medium" text="Cancel" />
                </PopoverClose>
                <Button
                  variant="primary"
                  shape="rectangular"
                  size="medium"
                  text="Discard"
                  onClick={resetAndCloseModal}
                />
              </div>
            </div>
            <PopoverArrow asChild>
              <svg width="10" height="5" viewBox="0 0 30 10" preserveAspectRatio="none">
                <polygon points="0,0 15,10 30,0" fill="white" />
              </svg>
            </PopoverArrow>
          </PopoverContent>
        </Popover>,
        <Button
          key="submit"
          variant="primary"
          shape="rectangular"
          size="large"
          text={isEditMode ? "Update rule" : "Create rule"}
          onClick={onSubmitClick}
        />,
      ]}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-4 rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 p-3">
          <div className="flex items-center gap-4">
            <Dropdown
              onChange={onControlTypeChange}
              value={selectedControlType as DropdownOption}
              options={controlTypeOptions}
              isClearable={false}
              isSearchable={false}
            />
            <Text variant="medium" color="text-500" className="font-bold">
              when the following MCC is
            </Text>
          </div>
          {selectedControlType?.value === "spendingLimit" && (
            <div className="flex flex-col gap-2 rounded-lg border-[1px] border-solid border-neutrals-300 px-4 py-3">
              <div className="flex justify-between">
                <div className="flex items-center justify-start gap-1">
                  <Text variant="medium" color="text-500" weight="bold" className="self-center">
                    Total card limit *
                  </Text>
                  <LimitInputLegend />
                </div>
                <div className="w-[16.3rem]">
                  <CardLimitInput
                    placeholder="Add amount"
                    onChange={(value) => setTotalCardLimit(value!)}
                    value={totalCardLimit}
                    error={errors.totalCardLimit}
                  />
                </div>
              </div>
              {cardBehavior === CardBehavior.customCycle && (
                <>
                  <div className="flex justify-between">
                    <div className="flex items-center justify-start gap-1">
                      <Text variant="medium" color="text-500" weight="bold" className="self-center">
                        Max daily limit
                      </Text>
                      <LimitInputLegend />
                    </div>
                    <div className="w-[16.3rem]">
                      <CardLimitInput
                        placeholder="Add amount"
                        onChange={setMaxDailyLimit}
                        value={maxDailyLimit}
                        error={errors.maxDailyLimit}
                        isDisabled={frequency === "daily"}
                        disabledTooltip="A max daily limit cannot be set when the Template’s reset frequency is Daily."
                      />
                    </div>
                  </div>
                  <div className="flex justify-between">
                    <Text variant="medium" color="text-500" weight="bold" className="self-center">
                      Single transaction limit
                    </Text>
                    <div className="w-[16.3rem]">
                      <CardLimitInput
                        placeholder="Add amount"
                        onChange={setSingleTransactionLimit}
                        value={singleTransactionLimit}
                        error={errors.singleTransactionLimit}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
        <div>
          <Input
            placeholder="Search merchant categories"
            value={search}
            onKeyDown={searchOnKeyDown}
            onChange={(e) => setSearch(e.target.value)}
            icon={
              <Icon background="transparent" color="text-neutrals-950" name="Search" size="small" />
            }
            iconAfter={
              search && (
                <Button
                  variant="ghost"
                  shape="pill"
                  size="small"
                  iconName="X"
                  iconPosition="only"
                  color="text-neutrals-950"
                  onClick={() => setSearch("")}
                />
              )
            }
          />
        </div>
        <div className="flex gap-4">
          <div
            className="flex h-[25.75rem] max-h-[25.75rem] w-1/2 flex-col gap-2 overflow-y-auto"
            data-testid="left-column"
          >
            {(leftColSearchResults ?? leftColContent).map((group) => (
              <MccPickerListItem
                key={group.ID}
                group={group}
                selectMccGroup={selectMccGroup}
                unselectMccGroup={unselectMccGroup}
                selectSingleMcc={selectSingleMcc}
                unselectSingleMcc={unselectSingleMcc}
                expandGroup={expandGroup}
                collapseGroup={collapseGroup}
                column="left"
                search={search}
              />
            ))}
            {search && leftColSearchResults?.length === 0 && (
              <NoResultsBanner text="No MCCs meet the search criteria" className="mt-[13.5rem]" />
            )}
          </div>
          <div
            className="flex h-[25.75rem] max-h-[25.75rem] w-1/2 flex-col gap-2 overflow-y-auto rounded-lg border border-solid border-neutrals-300 p-3"
            data-testid="right-column"
          >
            <Text variant="medium" color="text-400" className="font-bold">{`${calcMccsCount(
              rightColContent,
            )} MCCs selected`}</Text>
            <div className="flex flex-col gap-2">
              {(rightColSearchResults ?? rightColContent).map((group) => (
                <MccPickerListItem
                  key={group.ID}
                  group={group}
                  selectMccGroup={selectMccGroup}
                  unselectMccGroup={unselectMccGroup}
                  selectSingleMcc={selectSingleMcc}
                  unselectSingleMcc={unselectSingleMcc}
                  expandGroup={expandGroup}
                  collapseGroup={collapseGroup}
                  column="right"
                  search={search}
                />
              ))}
              {search && rightColSearchResults?.length === 0 && (
                <NoResultsBanner
                  text="No MCCs selected meet the search criteria"
                  className="mt-[11rem]"
                />
              )}
              {!search && rightColContent?.length === 0 && (
                <NoResultsBanner text="No MCCs selected" className="mt-[11rem]" />
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
