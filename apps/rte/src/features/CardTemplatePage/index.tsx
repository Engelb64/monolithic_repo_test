import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useHistory, useParams } from "react-router-dom";
import { toast } from "sonner";

import type {
  CardMerchantRules as CardMerchantRulesType,
  TCreateableTemplate,
} from "@core/card-templates-sdk";
import { CadenceCycleMonthDays, CardBehavior, type TCadence } from "@core/cards-sdk";
import {
  Button,
  Card,
  Icon,
  Input,
  Text,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@core/ui";
import { Spin } from "@core/ui-legacy";
import { cn } from "@core/ui/lib/utils";

import NoCard from "../../assets/imgs/no-card.svg";
import type { CardType } from "../../common/types";
import CardControlsStep from "../../components/AdvancedCardControl/CardControlsStep";
import { CardLimits } from "../../components/AdvancedCardControl/CardLimits";
import { CardMerchantRules } from "../../components/AdvancedCardControl/CardMerchantRules";
import { FrequencyInfoItem } from "../../components/AdvancedCardControl/FrequencyInfoItem";
import {
  useCardControlsValidation,
  useMerchantRulesValidation,
} from "../../components/AdvancedCardControl/hooks/useValidation";
import MerchantRulesStep from "../../components/AdvancedCardControl/MerchantRulesStep";
import { ErrorContainer } from "../../components/ComponentError";
import { InfoItem } from "../../components/InfoItem";
import { showErrorToast, showLoadingToast, showSuccessToast } from "../../components/Toast";
import { DEFAULT_PAGE_LIMIT } from "../../services/graphql/queries";
import { createCardTemplate, useCardsByTemplateId } from "../../services/rest/cardTemplates/api";
import {
  CardTemplateDtoSchema,
  type CardTemplateDtoType,
} from "../../services/rest/cardTemplates/cardTemplates";
import { wrapRequest } from "../../services/rest/utils";
import * as Routes from "../../utils/routes";
import TemplateDetailsCard from "../CardsPage/TemplateDetailsCard";
import FilterBar from "../CardTemplatesPage/FilterBar";
import { ConfirmSaveModal } from "./ConfirmSaveModal";
import { DiscardChangesModal } from "./DiscardChangesModal";
import { saveTemplateChanges } from "./SaveTemplatesChanges";

type TabID = "cardControls" | "merchantRules" | "cards";
type Tab = {
  id: TabID;
  label: string;
};

const CardTemplatePage = () => {
  const { id } = useParams<{ id: string }>();
  const history = useHistory();
  const [isEditMode, setIsEditMode] = useState(false);
  const [isEditNameMode, setIsEditNameMode] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [templateDescription, setTemplateDescription] = useState("");
  const [frequency, setFrequency] = useState<TCadence | undefined>(undefined);
  const [totalCardLimit, setTotalCardLimit] = useState<number | undefined>();
  const [maxDailyLimit, setMaxDailyLimit] = useState<number | undefined>();
  const [singleTransactionLimit, setSingleTransactionLimit] = useState<number | undefined>();
  const [merchantRules, setMerchantRules] = useState<CardMerchantRulesType>({
    enabled: true,
    limit: [],
  });
  const [isResetFrequencyControlsOpen, setIsResetFrequencyControlsOpen] = useState(true);
  const [isCardLimitControlsOpen, setIsCardLimitControlsOpen] = useState(true);
  const [isUpdateTemplateInProgress, setIsUpdateTemplateInProgress] = useState(false);
  const [isDiscardChangesModalOpen, setIsDiscardChangesModalOpen] = useState(false);
  const [isConfirmSaveModalOpen, setConfirmSaveModalOpen] = useState<boolean>(false);
  const [modifiedTemplate, setModifiedTemplate] = useState<CardTemplateDtoType | null>(null);

  const { errors: cardControlsErrors, validateFields: validateCardControlsFields } =
    useCardControlsValidation();
  const { errors: merchantRulesErrors, validateFields: validateMerchantRulesFields } =
    useMerchantRulesValidation();
  const [currentTab, setCurrentTab] = useState<TabID>("cardControls");
  const tabs: Tab[] = [
    { id: "cardControls", label: "Card Controls" },
    { id: "merchantRules", label: "Merchant Rules" },
    { id: "cards", label: "Cards" },
  ];

  const PAGE_SIZE_OPTIONS = ["25", "50", "75", "100"];

  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ["cardTemplates", id],
    queryFn: () =>
      wrapRequest({
        url: `/card-templates/v3.0/${id}`,
        method: "GET",
        schema: CardTemplateDtoSchema,
      }),
  });

  const {
    filters: { limit, prefix, page },
    data: listCardsData,
    loading: isLoadingCards,
    error: errorCards,
    totalItems,
    handlePageChange,
    handleSizeChange,
    handlePrefixChange,
  } = useCardsByTemplateId({
    templateId: id,
    limit: DEFAULT_PAGE_LIMIT,
    offset: null,
    prefix: "",
    page: 1,
  });

  const formattedCards = listCardsData?.items?.map((card) => ({
    ...card,
    cardInfo: {
      last4: card?.last4 ?? card.ID.slice(-4),
      expirationYYMM: card.expirationYYMM,
      cardFormat: card.cardFormat,
    },
  })) as unknown as CardType[];

  const setInitialData = (template) => {
    if (template) {
      setTemplateName(template.name);
      setTemplateDescription(template.description ?? "");
      setFrequency(template.cadence);
      setIsCardLimitControlsOpen(!!template.cardLimit);
      setIsResetFrequencyControlsOpen(!!template.cadence);
      setTotalCardLimit(template.cardLimit);
      setMaxDailyLimit(template.dailyLimit);
      setSingleTransactionLimit(template.transactionLimit);
      setMerchantRules(template.rules as CardMerchantRulesType);
    }
  };
  const startEditing = () => {
    if (currentTab === "cards") setCurrentTab("cardControls");
    setIsEditMode(true);
  };
  const onTabChange = (tab: TabID) => {
    if (
      tab === "cardControls" &&
      !validateCardControlsFields({
        title: templateName,
        isResetFrequencyControlsOpen,
        isCardLimitControlsOpen,
        totalCardLimit,
        maxDailyLimit,
        singleTransactionLimit,
      })
    ) {
      return;
    }

    if (tab === "merchantRules" && !validateMerchantRulesFields({ merchantRules })) {
      return;
    }

    setCurrentTab(tab);
  };
  // eslint-disable-next-line function-name/starts-with-verb
  const discardChanges = () => {
    setInitialData(data);
    setIsDiscardChangesModalOpen(false);
    setIsEditNameMode(false);
    setIsEditMode(false);
  };

  const getCurrentTemplate = (): CardTemplateDtoType => ({
    ...data!,
    name: templateName,
    description: templateDescription ?? null,
    cadence:
      isResetFrequencyControlsOpen && frequency
        ? frequency
        : (data?.cadence ?? CadenceCycleMonthDays[1]),
    cardLimit: isCardLimitControlsOpen ? totalCardLimit : data!.cardLimit,
    dailyLimit: isCardLimitControlsOpen ? maxDailyLimit : data!.dailyLimit,
    transactionLimit: isCardLimitControlsOpen ? singleTransactionLimit : data!.transactionLimit,
    rules: merchantRules,
  });

  const confirmChanges = () => {
    setModifiedTemplate(getCurrentTemplate());
    setConfirmSaveModalOpen(true);
  };

  const createNewCardTemplate = async () => {
    const currentTemplate = modifiedTemplate;
    showLoadingToast("Creating new card template");
    const newTemplate: TCreateableTemplate = {
      ...currentTemplate,
      name: `Copy of ${currentTemplate?.name}`,
      isDefault: false,
      cardBehavior: currentTemplate?.cardBehavior ?? CardBehavior.customCycle,
      cadence: (currentTemplate?.cadence as TCadence) ?? null,
    };

    try {
      await createCardTemplate({ template: newTemplate });
      toast.dismiss();
      showSuccessToast(`Template duplicated as Copy of ${currentTemplate?.name}`);
    } catch {
      toast.dismiss();
      showErrorToast("Error creating new template");
    } finally {
      setConfirmSaveModalOpen(false);
      await refetch();
    }
  };

  const saveChanges = async () => {
    setConfirmSaveModalOpen(false);
    setIsUpdateTemplateInProgress(true);

    await saveTemplateChanges({
      original: {
        ...data!,
        description: data!.description ?? null,
        rules: data!.rules ?? { enabled: true, limit: [] },
      },
      current: {
        name: templateName,
        description: templateDescription,
        frequency,
        isResetFrequencyControlsOpen,
        isCardLimitControlsOpen,
        totalCardLimit,
        maxDailyLimit,
        singleTransactionLimit,
        merchantRules,
      },
      id,
      refetch: async () => {
        await refetch();
      },
      setIsUpdateTemplateInProgress,
      setIsEditNameMode,
      setIsEditMode,
      validateMerchantRulesFields: (params: { merchantRules: unknown }) =>
        validateMerchantRulesFields({
          merchantRules: params.merchantRules as CardMerchantRulesType,
        }),
      validateCardControlsFields,
    });
  };

  useEffect(() => setInitialData(data), [data]);

  if (error) {
    return (
      <div className="flex h-[calc(100vh-9rem)] items-center justify-center">
        <ErrorContainer variant="section" />
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="flex h-[calc(100vh-9rem)] items-center justify-center">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <>
      <ConfirmSaveModal
        open={isConfirmSaveModalOpen}
        closeModal={() => setConfirmSaveModalOpen(false)}
        template={modifiedTemplate || getCurrentTemplate()}
        onCancel={() => setConfirmSaveModalOpen(false)}
        onCreateNewTemplate={() => {
          void createNewCardTemplate();
        }}
        onUpdateCards={() => {
          void saveChanges();
        }}
      />
      <div className="mx-auto w-[67.5rem]">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <button
              className={cn(
                "flex items-center appearance-none bg-transparent border-none p-0 m-0 outline-none",
                isEditNameMode && "invisible",
              )}
              onClick={() => history.replace(Routes.CARD_TEMPLATES)}
            >
              <Icon
                name="ChevronLeft"
                customSize={{ container: "h-4 w-4", icon: 16 }}
                color="neutrals-500"
                background="transparent"
              />
              <Text variant="body" color="neutrals-500">
                Card Templates
              </Text>
            </button>
            <div>
              {isEditMode && isEditNameMode ? (
                <Input
                  placeholder="Template name"
                  className="m-0 border-none bg-transparent p-0 text-2xl font-semibold text-black outline-none"
                  onChange={(e) => setTemplateName(e.target.value)}
                  onBlur={() => setIsEditNameMode(false)}
                  value={templateName}
                  error={cardControlsErrors.title}
                />
              ) : (
                <Text variant="h1" color="text-500" weight="bold">
                  {templateName}
                  {isEditMode && (
                    <Button
                      variant="ghost"
                      shape="pill"
                      iconName="PencilLine"
                      iconPosition="only"
                      color="text-500"
                      onClick={() => setIsEditNameMode(true)}
                    />
                  )}
                </Text>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isEditMode && (
              <>
                <Button
                  variant="secondary"
                  size="large"
                  shape="rectangular"
                  text="Cancel"
                  onClick={() => setIsDiscardChangesModalOpen(true)}
                />
                <Button
                  variant="primary"
                  size="large"
                  shape="rectangular"
                  text="Save"
                  onClick={confirmChanges}
                  isLoading={isUpdateTemplateInProgress}
                />
              </>
            )}
            {!isEditMode && (
              <>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="destructive"
                        shape="pill"
                        size="large"
                        iconName="Trash"
                        iconPosition="only"
                      />
                    </TooltipTrigger>
                    <TooltipContent>Delete</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="secondary"
                        shape="pill"
                        size="large"
                        iconName="Copy"
                        iconPosition="only"
                      />
                    </TooltipTrigger>
                    <TooltipContent>Duplicate</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                <Button
                  variant="secondary"
                  size="large"
                  shape="rectangular"
                  text="Save as default"
                />
                <Button
                  variant="primary"
                  size="large"
                  shape="rectangular"
                  text="Edit"
                  onClick={() => startEditing()}
                />
              </>
            )}
          </div>
        </div>
        <div className="flex justify-between">
          <div className="w-[15.75rem] p-1">
            {tabs.map((tab) => {
              if (isEditMode && tab.id === "cards") return null;
              return (
                <button
                  className={cn(
                    "block w-full bg-transparent border-none m-0 outline-none shadow-none appearance-none p-2 cursor-pointer text-left",
                    currentTab === tab.id && "bg-neutrals-100 rounded-lg",
                  )}
                  onClick={() => onTabChange(tab.id)}
                  key={tab.id}
                >
                  <Text
                    variant="subtext"
                    weight="bold"
                    color={currentTab === tab.id ? "text-500" : "text-400"}
                  >
                    {tab.label}
                    {tab.label === "Cards" && !!totalItems && ` (${totalItems})`}
                  </Text>
                </button>
              );
            })}
          </div>
          <div className="w-[50.25rem]">
            {currentTab === "cardControls" && !isEditMode && (
              <div>
                <div className="mb-6 flex items-center justify-start gap-2 rounded-lg border-[1px] border-solid border-primary-400 bg-primary-200 p-3">
                  <Icon name="Info" size="small" background="transparent" color="primary-400" />
                  <Text variant="medium" color="text-500">
                    This template will only apply to{" "}
                    {data.cardBehavior === CardBehavior.customCycle
                      ? "Physical and Virtual Cards"
                      : "Single Purchase Virtual Cards"}
                    .
                  </Text>
                </div>
                <Card variant="section">
                  <div className="flex flex-col gap-2">
                    <Text variant="body" color="text-500" weight="bold">
                      Card controls
                    </Text>
                    {data.description && (
                      <InfoItem
                        variant="icon"
                        label="Description"
                        value={data.description}
                        iconName="AlignLeft"
                      />
                    )}
                    <FrequencyInfoItem label="Frequency" value={data?.cadence as TCadence} />
                    <CardLimits
                      totalCardLimit={data.cardLimit}
                      maxDailyLimit={data.dailyLimit}
                      singleTransactionLimit={data.transactionLimit}
                    />
                  </div>
                </Card>
              </div>
            )}
            {currentTab === "cardControls" && isEditMode && (
              <div>
                <CardControlsStep
                  isResetFrequencyControlsOpen={isResetFrequencyControlsOpen}
                  setIsResetFrequencyControlsOpen={setIsResetFrequencyControlsOpen}
                  isCardLimitControlsOpen={isCardLimitControlsOpen}
                  setIsCardLimitControlsOpen={setIsCardLimitControlsOpen}
                  cardBehavior={data.cardBehavior}
                  setTemplateDescription={setTemplateDescription}
                  setFrequency={setFrequency}
                  setTotalCardLimit={setTotalCardLimit}
                  setMaxDailyLimit={setMaxDailyLimit}
                  setSingleTransactionLimit={setSingleTransactionLimit}
                  totalCardLimit={totalCardLimit}
                  maxDailyLimit={maxDailyLimit}
                  singleTransactionLimit={singleTransactionLimit}
                  errors={cardControlsErrors}
                  frequency={frequency ?? ""}
                  isEditMode
                  templateDescription={templateDescription}
                />
              </div>
            )}
            {currentTab === "merchantRules" && !isEditMode && (
              <Card variant="section">
                <div className="flex flex-col gap-4">
                  <Text variant="body" color="text-500" weight="bold">
                    Merchant rules
                  </Text>
                  <CardMerchantRules rules={data.rules!} />
                </div>
              </Card>
            )}
            {currentTab === "merchantRules" && isEditMode && (
              <div>
                <MerchantRulesStep
                  errors={merchantRulesErrors}
                  merchantRules={merchantRules as CardMerchantRulesType}
                  setMerchantRules={setMerchantRules}
                  frequency={frequency ?? ""}
                  templateTotalCardLimit={totalCardLimit}
                  cardBehavior={data.cardBehavior}
                />
              </div>
            )}
            {currentTab === "cards" && (
              <div className="flex min-h-96 w-full scroll-m-0 flex-col justify-start gap-4 rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 p-4">
                <Spin spinning={isLoadingCards} blur>
                  {listCardsData && listCardsData?.items?.length > 0 ? (
                    <>
                      <FilterBar onPrefixChange={handlePrefixChange} prefix={prefix} />
                      <TemplateDetailsCard
                        cards={formattedCards}
                        error={errorCards}
                        loading={isLoadingCards}
                        pagination={{
                          pagination: {
                            current: page,
                            limit,
                            totalItems,
                            pageSize: limit,
                            pageSizeOptions: PAGE_SIZE_OPTIONS,
                            showSizeChanger: true,
                            hideOnSinglePage: false,
                            onShowSizeChange: (_, newSize) => handleSizeChange(newSize),
                          },
                          onPageChanged: handlePageChange,
                        }}
                      />
                    </>
                  ) : (
                    <div className="flex h-96 flex-col items-center justify-center gap-4">
                      <img src={NoCard} width={160} height={190} title="no cards" alt="no cards" />
                      <Text color="text-400">No cards</Text>
                    </div>
                  )}
                </Spin>
              </div>
            )}
          </div>
        </div>
      </div>
      <DiscardChangesModal
        open={isDiscardChangesModalOpen}
        closeModal={() => setIsDiscardChangesModalOpen(false)}
        onCancel={() => setIsDiscardChangesModalOpen(false)}
        onDiscard={discardChanges}
      />
    </>
  );
};

export default CardTemplatePage;
