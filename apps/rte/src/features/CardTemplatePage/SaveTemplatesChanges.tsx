// saveTemplateChanges.ts
import { isEqual } from "lodash";
import { toast } from "sonner";

import { showErrorToast, showLoadingToast, showSuccessToast } from "../../components/Toast";
import { updateCardTemplate } from "../../services/rest/cardTemplates/api";

type TemplateOriginal = {
  cadence: unknown;
  description: string | null;
  name: string;
  rules: unknown;
  cardLimit?: number;
  dailyLimit?: number;
  transactionLimit?: number;
};

type TemplateCurrent = {
  description: string;
  frequency: unknown;
  isCardLimitControlsOpen: boolean;
  isResetFrequencyControlsOpen: boolean;
  merchantRules: unknown;
  name: string;
  maxDailyLimit?: number;
  singleTransactionLimit?: number;
  totalCardLimit?: number;
};

export type SaveTemplateChangesParams = {
  current: TemplateCurrent;
  id: string;
  original: TemplateOriginal;
  refetch: () => Promise<void>;
  setIsEditMode: (flag: boolean) => void;
  setIsEditNameMode: (flag: boolean) => void;
  setIsUpdateTemplateInProgress: (flag: boolean) => void;
  validateCardControlsFields: (params: {
    isCardLimitControlsOpen: boolean;
    isResetFrequencyControlsOpen: boolean;
    title: string;
    maxDailyLimit?: number;
    singleTransactionLimit?: number;
    totalCardLimit?: number;
  }) => boolean;
  validateMerchantRulesFields: (params: { merchantRules: unknown }) => boolean;
};

type PatchOp = {
  op: "replace" | "remove";
  path: string;
  value?: unknown;
};

export const saveTemplateChanges = async ({
  original,
  current,
  id,
  refetch,
  setIsUpdateTemplateInProgress,
  setIsEditNameMode,
  setIsEditMode,
  validateMerchantRulesFields,
  validateCardControlsFields,
}: SaveTemplateChangesParams): Promise<boolean> => {
  if (!validateMerchantRulesFields({ merchantRules: current.merchantRules })) {
    setIsUpdateTemplateInProgress(false);
    return false;
  }
  if (
    !validateCardControlsFields({
      title: current.name,
      isResetFrequencyControlsOpen: current.isResetFrequencyControlsOpen,
      isCardLimitControlsOpen: current.isCardLimitControlsOpen,
      totalCardLimit: current.totalCardLimit,
      maxDailyLimit: current.maxDailyLimit,
      singleTransactionLimit: current.singleTransactionLimit,
    })
  ) {
    setIsUpdateTemplateInProgress(false);
    return false;
  }

  const diff: PatchOp[] = [];

  if (current.name !== original.name)
    diff.push({ op: "replace", path: "name", value: current.name });
  if (current.description !== original.description)
    diff.push({ op: "replace", path: "description", value: current.description });
  if (current.isResetFrequencyControlsOpen) {
    if (current.frequency !== original.cadence)
      diff.push({ op: "replace", path: "cadence", value: current.frequency });
  } else if (original.cadence) {
    diff.push({ op: "remove", path: "cadence" });
  }
  if (current.isResetFrequencyControlsOpen && current.isCardLimitControlsOpen) {
    if (current.totalCardLimit !== original.cardLimit)
      diff.push({ op: "replace", path: "cardLimit", value: current.totalCardLimit });
    if (current.maxDailyLimit !== original.dailyLimit)
      diff.push({ op: "replace", path: "dailyLimit", value: current.maxDailyLimit });
    if (current.singleTransactionLimit !== original.transactionLimit)
      diff.push({ op: "replace", path: "transactionLimit", value: current.singleTransactionLimit });
  } else {
    if (original.cardLimit) diff.push({ op: "remove", path: "cardLimit" });
    if (original.dailyLimit) diff.push({ op: "remove", path: "dailyLimit" });
    if (original.transactionLimit) diff.push({ op: "remove", path: "transactionLimit" });
  }
  if (!isEqual(current.merchantRules, original.rules))
    diff.push({ op: "replace", path: "rules", value: current.merchantRules });

  if (!diff.length) {
    setIsUpdateTemplateInProgress(false);
    return false;
  }

  showLoadingToast("Updating card template");
  try {
    await updateCardTemplate({ ID: id, patchBody: diff });
    showSuccessToast("Card template updated", "success-500");
    setIsEditNameMode(false);
    setIsEditMode(false);
    await refetch();
    return true;
  } catch {
    showErrorToast("Error updating the template. Please try again later");
    return false;
  } finally {
    setIsUpdateTemplateInProgress(false);
    toast.dismiss();
  }
};
