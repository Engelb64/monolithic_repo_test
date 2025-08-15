import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button, Card, Dropdown, Label, Modal, Text, type DropdownOption } from "@core/ui";
import { Form, Spin } from "@core/ui-legacy";

import type { ApplyTemplateCardModalProps } from "../../../features/CardsPage/types";
import {
  ApplyTemplateDtoSchema,
  CardTemplateDtoSchema,
  CardTemplatesListSchema,
  type CardTemplateListType,
} from "../../../services/rest/cardTemplates/cardTemplates";
import { wrapRequest } from "../../../services/rest/utils";
import { CardMerchantRules } from "../../AdvancedCardControl/CardMerchantRules";
import { showErrorToast, showLoadingToast, showSuccessToast } from "../../Toast";
import CardControlsSection from "./CardControlsSection";

type ModalType = "applyTemplate" | "applyNoTemplate" | "selectTemplate";

const ApplyTemplateModal = ({ cards, onCancel }: ApplyTemplateCardModalProps) => {
  const [currentModal, setCurrentModal] = useState<ModalType>("selectTemplate");
  const [selectedTemplateID, setSelectedTemplateID] = useState<string | null>(null);
  const [templates, setTemplates] = useState<CardTemplateListType>([]);
  const [isApplying, setIsApplying] = useState(false);
  const [errorApply, setErrorApply] = useState<string | null>(null);

  const selectedCardTypes = useMemo(() => {
    return [...new Set(cards.map((card) => card.cardBehavior))];
  }, [cards]);

  const isMixedSelection = selectedCardTypes.length > 1;

  const {
    error: errorList,
    isLoading,
    refetch,
  } = useQuery(
    ["templateList"],
    () =>
      wrapRequest({
        url: "/card-templates/v3.0/dropdown-list",
        method: "GET",
        schema: CardTemplatesListSchema,
      }),
    {
      onSuccess: (newData) => {
        setTemplates(newData);
      },
      refetchOnMount: true,
    },
  );
  const refetchFunction = useCallback(async () => {
    await refetch();
  }, [refetch]);

  useEffect(() => {
    if (currentModal === "selectTemplate") {
      void refetchFunction();
    }
  }, [currentModal, refetchFunction]);

  const filteredTemplates = useMemo(() => {
    if (selectedCardTypes.length === 1) {
      return templates.filter((template) => {
        return template.cardBehavior === selectedCardTypes[0];
      });
    }
    return templates;
  }, [templates, selectedCardTypes]);

  const dropdownOptions: DropdownOption[] = isMixedSelection
    ? [{ label: "No template", value: null }]
    : [
        { label: "No template", value: null },
        ...filteredTemplates.map((template) => ({
          label: template.name,
          value: template.ID,
        })),
      ];

  const [templateDropdownValue, setTemplateDropdownValue] = useState<DropdownOption>({
    label: "No template",
    value: null,
  });

  const {
    data: templateDetails,
    error: templateError,
    isLoading: isTemplateLoading,
  } = useQuery(
    ["templateDetails", selectedTemplateID],
    () =>
      wrapRequest({
        url: `/card-templates/v3.0/${selectedTemplateID}`,
        method: "GET",
        schema: CardTemplateDtoSchema,
      }),
    { enabled: !!selectedTemplateID },
  );

  const handleContinue = () => {
    setSelectedTemplateID(templateDropdownValue?.value ?? null);
    if (templateDropdownValue?.value === null) setCurrentModal("applyNoTemplate");
    else if (templateDropdownValue?.value) setCurrentModal("applyTemplate");
  };

  const handleApplyTemplate = async () => {
    setIsApplying(true);
    setErrorApply(null);
    showLoadingToast("Applying card templates");
    try {
      await wrapRequest({
        url: "/cards/v3.0/template/bulk",
        method: "POST",
        data: { templateID: selectedTemplateID, cardIds: cards.map((card) => card.ID) },
        schema: ApplyTemplateDtoSchema,
      });
      setCurrentModal("selectTemplate");
      toast.dismiss();
      showSuccessToast("Card templates applied");
      onCancel();
    } catch (error) {
      setErrorApply(error instanceof Error ? error.message : "Failed to apply template");
      toast.dismiss();
      showErrorToast("Error applying the templates. Please try again later");
    } finally {
      setIsApplying(false);
    }
  };

  const getActionButtons = (modalType: ModalType) => [
    <Button
      key="Cancel"
      text="Cancel"
      size="large"
      variant="secondary"
      disabled={isLoading}
      onClick={onCancel}
    />,
    <Button
      key={modalType}
      text={modalType === "selectTemplate" ? "Continue" : "Apply Template"}
      size="large"
      variant="primary"
      disabled={isMixedSelection || (modalType !== "applyTemplate" && !templateDropdownValue)}
      isLoading={
        (modalType !== "applyTemplate" && isLoading) ||
        (modalType === "applyTemplate" && isTemplateLoading) ||
        isApplying
      }
      onClick={modalType === "selectTemplate" ? handleContinue : handleApplyTemplate}
    />,
  ];

  return (
    <>
      {currentModal === "selectTemplate" && (
        <Modal
          open
          title="Apply template"
          className="overflow-visible"
          closeModal={onCancel}
          actionButtons={getActionButtons("selectTemplate")}
          height="auto"
          warning={
            isMixedSelection
              ? "Please note that you have selected both single purchase virtual cards and recurring cards. The template selected will only apply to cards of the same template type."
              : undefined
          }
        >
          <div className="flex flex-col gap-4">
            <Text variant="medium" color="text-500" className="font-[350]">
              Card templates allow you to select a set of controls to easily apply to a group of
              cards. You can configure them on the Card Templates page. Select a template to apply
              to the selected cards.
            </Text>
            <Card variant="section">
              <Label>Card Template</Label>
              <Dropdown
                placeholder="Choose template"
                onChange={(value) => setTemplateDropdownValue(value)}
                value={templateDropdownValue || null}
                options={dropdownOptions}
                enableInfiniteScroll
                isLoading={isLoading}
              />
              <Text variant="subtext" color="danger-600">
                {errorList instanceof Error ? errorList.message : ""}
              </Text>
            </Card>
          </div>
        </Modal>
      )}
      {currentModal === "applyNoTemplate" && (
        <Modal
          open
          title="Apply template"
          closeModal={onCancel}
          actionButtons={getActionButtons("applyNoTemplate")}
          height="auto"
          warning="This action will remove any templates on these cards and their associated controls."
        >
          <Text>
            Using <b>No Template</b> will remove any templates that are currently applied to these
            cards. Do you wish to proceed?
          </Text>
        </Modal>
      )}
      {currentModal === "applyTemplate" && (
        <Modal
          open
          width="medium"
          title="Apply template"
          closeModal={onCancel}
          warning="The following controls will replace the card controls of the selected cards."
          actionButtons={getActionButtons("applyTemplate")}
          height="large"
        >
          <div className="flex flex-col gap-6 overflow-y-auto">
            {templateError && (
              <Text variant="subtext" color="danger-600">
                {(templateError as Error).message}
              </Text>
            )}
            {errorApply && (
              <Text variant="subtext" color="danger-600">
                {errorApply}
              </Text>
            )}
            {templateDetails ? <CardControlsSection templateDetails={templateDetails} /> : <Spin />}
            {templateDetails?.rules ? (
              <CardMerchantRules rules={templateDetails.rules} />
            ) : (
              <Spin />
            )}
          </div>
        </Modal>
      )}
    </>
  );
};
export default Form.create<ApplyTemplateCardModalProps>()(ApplyTemplateModal);
