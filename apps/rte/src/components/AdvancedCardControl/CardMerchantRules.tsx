import { useRef } from "react";

import {
  getCountOfMCCsInRule,
  getMCCGroupsAffectedByRule,
  getMCCsInRuleForGroup,
  type CardMerchantRules as CardMerchantRulesType,
  type MerchantLimitRule,
  type MerchantRestrictionRule,
} from "@core/card-templates-sdk";
import {
  Badge,
  Button,
  Icon,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";

const RuleLimit = ({ amount, limitTitle }) => {
  return (
    <div className="flex gap-2">
      <Icon
        background="transparent"
        color="text-400"
        name="CornerDownRight"
        customSize={{ container: "h-[1.375rem] w-[0.875rem]", icon: 14 }}
      />
      <div className="flex flex-col">
        <Text color="text-500" variant="medium">
          Set {limitTitle} to ${Math.ceil(amount / 100).toLocaleString()}
        </Text>
      </div>
    </div>
  );
};

const MccGroupTextTooltip = ({ mccs }) => {
  return (
    <div className="flex flex-col gap-[0.625rem]">
      {mccs.map((mcc) => (
        <div key={mcc.ID} className="flex justify-between">
          <Text color="text-500" variant="medium">
            {mcc.name}
          </Text>
          <Text color="text-300" variant="medium">
            {mcc.ID}
          </Text>
        </div>
      ))}
    </div>
  );
};

const MccGroupText = ({ group, rule }) => {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger className="m-0 appearance-none border-none bg-transparent p-0 text-left text-inherit outline-none">
          <Text color="text-500" variant="medium" className="inline font-bold hover:underline">
            {group.name}
          </Text>
        </TooltipTrigger>
        <TooltipContent>
          <MccGroupTextTooltip mccs={getMCCsInRuleForGroup(rule, group.ID)} />
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

export const CardMerchantRules = ({
  rules,
  setSelectedRule,
  showOnlyRestrictions = false,
}: {
  rules: CardMerchantRulesType;
  setSelectedRule?: (rule: {
    action: "edit" | "delete";
    rule: MerchantLimitRule | MerchantRestrictionRule;
    type: "restrict" | "limit";
    index?: number;
  }) => void;
  showOnlyRestrictions?: boolean;
}) => {
  const keyMap = useRef(new WeakMap());

  return (
    <div className="mb-4 flex w-full flex-col gap-3">
      {rules?.restrict && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-solid border-neutrals-300 px-2 py-1">
          <div className="flex flex-row items-center gap-2">
            <div className="flex items-center">
              {rules.restrict.controlType === "deny" ? (
                <Icon
                  background="neutrals-300"
                  color="danger-600"
                  name="CircleOff"
                  customSize={{ container: "h-6 w-6", icon: 12 }}
                />
              ) : (
                <Icon
                  background="neutrals-300"
                  color="success-500"
                  name="Check"
                  customSize={{ container: "h-6 w-6", icon: 12 }}
                />
              )}
            </div>
            <div className="block">
              <Text color="text-500" variant="medium" className="inline">
                {rules.restrict.controlType === "deny" ? "Block" : "Only allow"}{" "}
              </Text>
              <span>
                {getMCCGroupsAffectedByRule(rules.restrict)?.map((group, index) => (
                  <span key={group.ID}>
                    {index > 0 && ", "}
                    <MccGroupText key={group.ID} group={group} rule={rules.restrict} />
                  </span>
                ))}
              </span>
            </div>
          </div>
          <div className="flex gap-1">
            <div className="shrink-0 grow-0 whitespace-nowrap">
              <Badge
                text={`${getCountOfMCCsInRule(rules.restrict)} MCCs`}
                type="default"
                variant="neutral"
              />
            </div>
            {setSelectedRule && (
              <>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        shape="pill"
                        size="small"
                        iconName="PenLine"
                        iconPosition="only"
                        onClick={() =>
                          setSelectedRule({
                            type: "restrict",
                            action: "edit",
                            rule: rules.restrict!,
                          })
                        }
                      />
                    </TooltipTrigger>
                    <TooltipContent>
                      <Text variant="medium" color="text-500">
                        Edit rule
                      </Text>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="destructive"
                        shape="pill"
                        size="small"
                        iconName="Trash"
                        iconPosition="only"
                        onClick={() =>
                          setSelectedRule({
                            type: "restrict",
                            action: "delete",
                            rule: rules.restrict!,
                          })
                        }
                      />
                    </TooltipTrigger>
                    <TooltipContent>
                      <Text variant="medium" color="text-500">
                        Delete rule
                      </Text>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </>
            )}
          </div>
        </div>
      )}

      {!showOnlyRestrictions && (
        <div className="flex flex-col gap-3">
          {rules.limit?.map((rule, index) => {
            // The rules doesn't have a unique key and using mccs.join(",") as key is not a good idea
            // That's why we need to create a unique key for each rule
            if (!keyMap.current.has(rule)) {
              keyMap.current.set(rule, `rule-${Math.random().toString(36).slice(2, 11)}`);
            }

            const key = keyMap.current.get(rule);

            return (
              <div
                className="flex items-center justify-between gap-2 rounded-lg border border-solid border-neutrals-300 px-2 py-1"
                key={key}
              >
                <div className="flex flex-row items-center gap-2">
                  <div className="flex items-center">
                    <Icon
                      background="neutrals-300"
                      color="primary-500"
                      name="SlidersHorizontal"
                      customSize={{ container: "h-6 w-6", icon: 12 }}
                    />
                  </div>
                  <div>
                    <div className="block">
                      <Text color="text-500" variant="medium" className="inline">
                        {"For "}
                      </Text>
                      <span>
                        {getMCCGroupsAffectedByRule(rule)?.map((group, groupIndex) => (
                          <span key={group.ID}>
                            {groupIndex > 0 && ", "}
                            <MccGroupText key={group.ID} group={group} rule={rule} />
                          </span>
                        ))}
                      </span>
                    </div>
                    <RuleLimit amount={rule.cardLimit} limitTitle="card limit" />
                    {rule.dailyLimit && (
                      <RuleLimit amount={rule.dailyLimit} limitTitle="max daily limit" />
                    )}
                    {rule.transactionLimit && (
                      <RuleLimit
                        amount={rule.transactionLimit}
                        limitTitle="single transaction limit"
                      />
                    )}
                  </div>
                </div>
                <div className="flex gap-1">
                  <div className="shrink-0 grow-0 whitespace-nowrap">
                    <Badge
                      text={`${getCountOfMCCsInRule(rule)} MCCs`}
                      type="default"
                      variant="neutral"
                    />
                  </div>
                  {setSelectedRule && (
                    <>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              shape="pill"
                              size="small"
                              iconName="PenLine"
                              iconPosition="only"
                              onClick={() =>
                                setSelectedRule({
                                  type: "limit",
                                  action: "edit",
                                  index,
                                  rule,
                                })
                              }
                            />
                          </TooltipTrigger>
                          <TooltipContent>
                            <Text variant="medium" color="text-500">
                              Edit rule
                            </Text>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="destructive"
                              shape="pill"
                              size="small"
                              iconName="Trash"
                              iconPosition="only"
                              onClick={() =>
                                setSelectedRule({
                                  type: "limit",
                                  action: "delete",
                                  index,
                                  rule,
                                })
                              }
                            />
                          </TooltipTrigger>
                          <TooltipContent>
                            <Text variant="medium" color="text-500">
                              Delete rule
                            </Text>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
