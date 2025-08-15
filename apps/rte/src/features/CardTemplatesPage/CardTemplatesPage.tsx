import { useState } from "react";
import { useHistory } from "react-router-dom";

import { Button } from "@core/ui";
import { Spin } from "@core/ui-legacy";

import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";
import { DEFAULT_PAGE_LIMIT } from "../../services/graphql/queries";
import {
  handleDeleteAction,
  handleDuplicateAction,
  handleSetDefaultAction,
  useCardTemplates,
} from "../../services/rest/cardTemplates/api";
import { type CardTemplateDtoType } from "../../services/rest/cardTemplates/cardTemplates";
import { CONTACT_SUPPORT } from "../../utils/routes";
import ConfirmationModals, { type ConfirmationModalProps } from "./CardTemplateConfirmationModal";
import CardTemplatesList from "./CardTemplatesList";
import CreateCardTemplateModal from "./CreateCardTemplate/CreateCardTemplateModal";
import DisplayNoItems from "./DisplayNoItems";
import FilterBar from "./FilterBar";
import type { Action } from "./types";

const PAGE_SIZE_OPTIONS = ["25", "50", "75", "100"];

export const CardTemplatesPage = () => {
  const history = useHistory();
  const [isCreateTemplateModalOpen, setIsCreateTemplateModalOpen] = useState(false);
  const [modalState, setModalState] = useState<ConfirmationModalProps>({
    type: "default",
    isOpen: false,
    onConfirm: async () => {},
  });
  const {
    filters: { limit, prefix, page },
    query,
    handlePageChange,
    handleSizeChange,
    handlePrefixChange,
  } = useCardTemplates({
    limit: DEFAULT_PAGE_LIMIT,
    offset: null,
    page: 1,
    prefix: "",
  });
  const closeModal = () => {
    setModalState((prev) => ({ ...prev, isOpen: !prev.isOpen }));
  };

  const openModal = ({
    type,
    onConfirmAction,
  }: {
    onConfirmAction: () => Promise<void>;
    type:
      | "SetDefault"
      | "DeleteConfirmation"
      | "RemoveDefaultConfirmation"
      | "DeleteTemplate"
      | "default";
  }) => {
    setModalState({
      type,
      isOpen: true,
      onConfirm: async () => {
        await onConfirmAction();
        setModalState((prev) => ({ ...prev, isOpen: false }));
      },
      onCancel: () => {
        setModalState((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleActionClick = async (template: CardTemplateDtoType, action: Action) => {
    const { ID } = template[0] as { ID: string };

    switch (action) {
      case "setAsDefault":
        openModal({
          type: "SetDefault",
          onConfirmAction: () => handleSetDefaultAction(ID, true),
        });
        break;
      case "removeAsDefault":
        openModal({
          type: "RemoveDefaultConfirmation",
          onConfirmAction: () => handleSetDefaultAction(ID, false),
        });
        break;
      case "deleteTemplate":
        openModal({
          type: "DeleteConfirmation",
          onConfirmAction: () => handleDeleteAction(ID),
        });
        break;
      case "editTemplate":
        history.push(`/admin/cardtemplates/${template[0].ID}`);
        break;
      case "duplicateTemplate":
        {
          const templateCard = template[0] as CardTemplateDtoType;
          const newTemplate = await handleDuplicateAction(templateCard);
          if (newTemplate && "ID" in newTemplate)
            history.push(`/admin/cardtemplates/${newTemplate.ID}`);
        }
        break;
      default:
        break;
    }
  };

  return (
    <div className="flex items-center justify-center">
      <div className="flex w-[50.25rem] flex-col">
        <div className="flex items-start justify-between gap-2">
          <PageTitle
            subTitle={
              <>
                Create and edit card templates to make issuing and managing cards to your users
                easier.
                <div>
                  <Button
                    variant="link"
                    rel="noopener noreferrer"
                    href={CONTACT_SUPPORT}
                    text="What's a card template?"
                  />
                </div>
              </>
            }
          >
            Card Templates
          </PageTitle>
          <Button
            text="New Template"
            iconPosition="left"
            iconName="Plus"
            onClick={() => setIsCreateTemplateModalOpen(true)}
          />
        </div>
        <Section>
          <Spin spinning={query.isLoading} bordered>
            <FilterBar onPrefixChange={handlePrefixChange} prefix={prefix} />
            {query.data?.items?.length ? (
              <CardTemplatesList
                cardTemplates={query.data.items}
                loading={query.isLoading}
                error={query.error}
                onActionClick={handleActionClick}
                paginationParams={{
                  pagination: {
                    current: page,
                    totalItems: query.data.pagination.totalItems,
                    limit,
                    pageSize: limit,
                    pageSizeOptions: PAGE_SIZE_OPTIONS,
                    showSizeChanger: true,
                    hideOnSinglePage: false,
                    onShowSizeChange: (_, newSize) => handleSizeChange(newSize),
                  },
                  onPageChanged: handlePageChange,
                }}
              />
            ) : (
              <DisplayNoItems />
            )}
          </Spin>
        </Section>
      </div>
      {modalState.type && (
        <ConfirmationModals
          type={modalState.type}
          isOpen={modalState.isOpen}
          onCancel={closeModal}
          onConfirm={modalState.onConfirm}
        />
      )}
      <CreateCardTemplateModal
        isOpen={isCreateTemplateModalOpen}
        closeModal={() => setIsCreateTemplateModalOpen(false)}
      />
    </div>
  );
};
