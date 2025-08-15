import { useState } from "react";

import {
  getMCCGroups,
  type CardMerchantRules as CardMerchantRulesType,
  type MerchantLimitRule,
  type MerchantRestrictionRule,
} from "@core/card-templates-sdk";
import type { TCardBehavior } from "@core/cards-sdk";
import { Button, Icon, Modal, Switch, Text } from "@core/ui";

import { CONTACT_SUPPORT } from "../../utils/routes";
import { CardMerchantRules } from "./CardMerchantRules";
import { MccPicker } from "./MccPicker";

const MerchantRulesStep = ({
  errors,
  merchantRules,
  setMerchantRules,
  frequency,
  cardBehavior,
  templateTotalCardLimit,
}: {
  cardBehavior: TCardBehavior;
  errors: { merchantRules?: string };
  frequency: string;
  merchantRules: CardMerchantRulesType;
  setMerchantRules: (value: CardMerchantRulesType) => void;
  templateTotalCardLimit?: number;
}) => {
  const [isMccPickerOpen, setIsMccPickerOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState<{
    action: "edit" | "delete";
    rule: MerchantLimitRule | MerchantRestrictionRule;
    type: "limit" | "restrict";
    index?: number;
  } | null>(null);

  const closeMccPicker = () => {
    setIsMccPickerOpen(false);
    setSelectedRule(null);
  };

  const onSetSelectedRule = (rule) => {
    setSelectedRule(rule);
    if (rule.action === "edit") {
      setIsMccPickerOpen(true);
    }
  };

  const updateSelectedRule = (rule) => {
    if (selectedRule?.type === "limit") {
      setMerchantRules({
        ...merchantRules,
        limit: merchantRules.limit?.map((item, index) =>
          index === selectedRule.index ? rule : item,
        ),
      });
    } else {
      setMerchantRules({ ...merchantRules, restrict: rule });
    }
    setSelectedRule(null);
  };

  const deleteSelectedRule = () => {
    if (selectedRule?.type === "limit") {
      setMerchantRules({
        ...merchantRules,
        limit: merchantRules.limit?.filter((_, index) => index !== selectedRule.index),
      });
    } else {
      setMerchantRules({ ...merchantRules, restrict: undefined });
    }
    setSelectedRule(null);
  };

  const createRule = (rule) => {
    if (rule.controlType === "spendingLimit") {
      setMerchantRules({ ...merchantRules, limit: [...(merchantRules.limit || []), rule] });
    } else {
      setMerchantRules({ ...merchantRules, restrict: rule });
    }
  };

  return (
    <>
      <div className="flex max-h-[calc(100vh-5rem)] flex-col gap-4 overflow-y-auto rounded-lg border-[1px] border-solid border-neutrals-200 bg-neutrals-100 p-4">
        <div className="flex justify-between">
          <Text variant="body" color="text-500" weight="bold">
            Merchant rules
          </Text>
          <Switch
            data-testid="merchant-rules-switch"
            checked={merchantRules.enabled}
            onCheckedChange={(value) => setMerchantRules({ ...merchantRules, enabled: value })}
          />
        </div>
        {merchantRules.enabled ? (
          <div>
            <Text variant="body" color="text-500">
              Block or set a limit for merchant categories, identified by a merchant category code
              (MCC). If there are multiple rules set, the most restrictive limit will be enforced.
            </Text>
            <Button
              variant="link"
              shape="rectangular"
              size="medium"
              text={"View Corpay's List of MCCs"}
              iconNameRight="ArrowUpRightSquare"
              iconPosition="right"
              href={CONTACT_SUPPORT}
            />
            <CardMerchantRules rules={merchantRules} setSelectedRule={onSetSelectedRule} />
            <Button
              variant="secondary"
              shape="rectangular"
              size="medium"
              iconName="Plus"
              iconPosition="left"
              text="Add rule"
              onClick={() => setIsMccPickerOpen(true)}
            />
            {errors.merchantRules && (
              <>
                <Icon
                  name="AlertCircle"
                  color="danger-600"
                  customSize={{ container: "h-1 w-1", icon: 14 }}
                />
                <Text variant="subtext" color="danger-600">
                  {errors.merchantRules}
                </Text>
              </>
            )}
          </div>
        ) : (
          <Text variant="body" color="text-500">
            This template will not include any merchant category restrictions.
          </Text>
        )}
      </div>
      <MccPicker
        closeModal={closeMccPicker}
        open={isMccPickerOpen}
        mccGroups={getMCCGroups()}
        createRule={createRule}
        frequency={frequency}
        cardBehavior={cardBehavior}
        templateTotalCardLimit={templateTotalCardLimit}
        updateSelectedRule={updateSelectedRule}
        rule={selectedRule?.rule}
        limitRuleIndex={selectedRule?.index}
        merchantRules={merchantRules}
      />
      <Modal
        open={selectedRule?.action === "delete"}
        title="Delete rule?"
        closeModal={() => setSelectedRule(null)}
        actionButtons={[
          <Button
            key="cancel"
            text="Cancel"
            size="large"
            variant="secondary"
            shape="rectangular"
            onClick={() => setSelectedRule(null)}
          />,
          <Button
            key="delete"
            text="Delete rule"
            size="large"
            variant="destructive"
            shape="rectangular"
            onClick={() => deleteSelectedRule()}
          />,
        ]}
      >
        <Text variant="body">
          Are you sure you want to delete this rule? Once deleted, this action cannot be undone.
        </Text>
      </Modal>
    </>
  );
};

export default MerchantRulesStep;
