import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import type {
  CardTemplate,
  TCreateableTemplate,
  TUpdateableTemplate,
} from "@core/card-templates-sdk";
import type { TCadence } from "@core/cards-sdk";

import { showErrorToast, showSuccessToast } from "../../../components/Toast";
import { API_URL, fetchWithToken, getUriWithCorsProxy } from "../api";
import { defaultRequest, getJson, handleError, wrapRequest } from "../utils";
import {
  CardTemplateDtoSchema,
  CardTemplatePaginationDtoSchema,
  CreateCardTemplateDtoSchema,
  PaginatedCardSchema,
  TemplateDeleteSchema,
  UpdateCardTemplateDtoSchema,
  type CardTemplateDtoType,
  type UpdateCardTemplateDto,
} from "./cardTemplates";

const getCardTemplatesServiceUrl = (resource?: string) =>
  getUriWithCorsProxy(`${API_URL}/card-templates/v3.0/${resource || ""}`);

export type TCardTemplatesQueryParams = {
  limit: number;
  offset: string | null;
  page: number;
  prefix: string;
};
type TCardsByTemplateIdQueryParams = TCardTemplatesQueryParams & { templateId: string };

const BASE_URL = "/card-templates/v3.0/";
const CARD_URL = "/cards/v3.0/";

const buildCardTemplatesUrl = ({ limit, offset, prefix }: TCardTemplatesQueryParams): string => {
  const params = new URLSearchParams({
    limit: limit.toString(),
    ...(offset && { offset }),
    ...(prefix && { prefix }),
  });

  return `${BASE_URL}?${params.toString()}`;
};

const buildCardsByTemplateIdUrl = ({
  limit,
  offset,
  prefix,
  templateId,
}: TCardsByTemplateIdQueryParams): string => {
  const params = new URLSearchParams({
    templateids: templateId,
    limit: limit.toString(),
    ...(offset && { offset }),
    ...(prefix && { prefix }),
  });
  return `${CARD_URL}?${params.toString()}`;
};

export const createCardTemplate = async ({
  template,
}: {
  template: TCreateableTemplate;
}): Promise<CardTemplate | { errorMessage: string; status: number }> => {
  try {
    CreateCardTemplateDtoSchema.parse(template);
    const response: Response = await fetchWithToken(
      getCardTemplatesServiceUrl(),
      defaultRequest("POST", template),
    );

    const responseBody = (await getJson(response)) as Awaited<
      ReturnType<typeof createCardTemplate>
    >;

    return Promise.resolve(responseBody);
  } catch (error) {
    return handleError(error);
  }
};

export const updateCardTemplate = async ({
  ID,
  patchBody,
}: {
  ID: string;
  patchBody: UpdateCardTemplateDto;
}): Promise<CardTemplate | { errorMessage: string; status: number }> => {
  try {
    UpdateCardTemplateDtoSchema.parse(patchBody);
    const response: Response = await fetchWithToken(
      getCardTemplatesServiceUrl(ID),
      defaultRequest("PATCH", patchBody),
    );

    const responseBody = (await getJson(response)) as Awaited<
      ReturnType<typeof updateCardTemplate>
    >;

    return Promise.resolve(responseBody);
  } catch (error) {
    return handleError(error);
  }
};

export async function handleDeleteAction(templateID: string) {
  try {
    const response = await wrapRequest({
      url: `/card-templates/v3.0/${templateID}`,
      method: "DELETE",
      schema: TemplateDeleteSchema,
    });

    if (response === 204) {
      showSuccessToast("Template deleted successfully.");
    }
  } catch {
    showErrorToast("Error deleting template");
  }
}

export async function handleSetDefaultAction(templateID: string, isDefault: boolean) {
  try {
    const response = await wrapRequest({
      url: `/card-templates/v3.0/${templateID}`,
      method: "PATCH",
      schema: CardTemplateDtoSchema,
      data: [
        {
          op: "replace",
          path: "isDefault",
          value: isDefault,
        },
      ],
    });
    if (response !== null) {
      showSuccessToast(`Template ${isDefault ? "removed as" : "set as"} default successfully.`);
    }
  } catch {
    showErrorToast("Error updating default template");
  }
}

export async function handleDuplicateAction(templateCard: CardTemplateDtoType) {
  const duplicatedTemplate: TUpdateableTemplate = {
    ...templateCard,
    name: `Copy of ${templateCard.name}`,
    cadence: templateCard.cadence as TCadence,
  };

  try {
    const template = await createCardTemplate({ template: duplicatedTemplate });
    showSuccessToast(`Template: Copy of ${templateCard.name} as been created`);
    return template;
  } catch {
    showErrorToast("Error duplicating template");
  }
  return null;
}
export const useCardTemplates = (initialFilters: TCardTemplatesQueryParams) => {
  const [filters, setFilters] = useState<TCardTemplatesQueryParams>(initialFilters);
  const url = useMemo(() => buildCardTemplatesUrl(filters), [filters]);

  const query = useQuery(["templateList", url], () =>
    wrapRequest({ url, method: "GET", schema: CardTemplatePaginationDtoSchema }),
  );

  const handlePageChange = ({ currentPageNumber }: { currentPageNumber: number }) => {
    if (query.data?.pagination) {
      if (filters.page < currentPageNumber) {
        setFilters((prev) => ({
          ...prev,
          page: prev.page + 1,
          offset: query.data.pagination.offset,
        }));
      } else if (filters.page > currentPageNumber) {
        setFilters((prev) => ({
          ...prev,
          page: prev.page - 1,
          offset: query.data.pagination.previousOffset,
        }));
      }
    }
  };

  const handleSizeChange = (limit: number) => {
    setFilters((prev) => ({ ...prev, limit, offset: null, page: 1 }));
  };

  const handlePrefixChange = (prefix: string) => {
    setFilters((prev) => ({ ...prev, prefix, offset: null, page: 1 }));
  };

  return { filters, query, handlePageChange, handleSizeChange, handlePrefixChange };
};
export const useCardsByTemplateId = (initialFilters: TCardsByTemplateIdQueryParams) => {
  const [filters, setFilters] = useState<TCardsByTemplateIdQueryParams>(initialFilters);

  const url = useMemo(() => buildCardsByTemplateIdUrl(filters), [filters]);

  const query = useQuery(["cardsByTemplate", url], () =>
    wrapRequest({ url, method: "GET", schema: PaginatedCardSchema }),
  );

  const handlePageChange = ({ currentPageNumber }: { currentPageNumber: number }) => {
    if (query.data?.pagination) {
      if (filters.page < currentPageNumber) {
        setFilters((prev) => ({
          ...prev,
          offset: query.data.pagination.offset,
          page: prev.page + 1,
        }));
      } else if (filters.page > currentPageNumber) {
        setFilters((prev) => ({
          ...prev,
          offset: query.data.pagination.previousOffset,
          page: prev.page - 1,
        }));
      }
    }
  };

  const handleSizeChange = (limit: number) => {
    setFilters((prev) => ({ ...prev, limit, offset: null, page: 1 }));
  };

  const handlePrefixChange = (prefix: string) => {
    setFilters((prev) => ({ ...prev, prefix, offset: null, page: 1 }));
  };

  return {
    filters,
    data: query.data,
    loading: query.isLoading,
    error: query.error,
    totalItems: query.data?.pagination?.totalItems,
    handlePageChange,
    handleSizeChange,
    handlePrefixChange,
  };
};
