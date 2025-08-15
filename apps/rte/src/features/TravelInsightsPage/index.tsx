import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient, useQuery as useTanstackQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useQuery } from "react-apollo";
import { toast } from "sonner";
import styled from "styled-components";

import { Button, Icon, type DateRange } from "@core/ui";

import AuthUserContext from "../../common/contexts/AuthUserContext";
import { constructFilterQuery } from "../../common/core-refactor/utils";
import useAsyncJobs from "../../common/useAsyncJobs";
import PageTitle from "../../components/PageTitle";
import { GET_INSIGHTS_VIEWER_OF } from "../../services/graphql/queries";
import { getFields, getFieldsQueryKey } from "../../services/rest/forms/api";
import {
  getTravelInsights,
  getTravelInsightsQueryKey,
  useHasTravelInsights,
} from "../../services/rest/travelInsights/api";
import { getViewQueryKey, getViews } from "../../services/rest/views/api";
import type { View, ViewFilter } from "../../services/rest/views/views";
import { ASYNC_JOB, comdataTZ } from "../../utils/asyncJobs";
import type { IAuthUser } from "../UserInfoPage/types";
import FilterOptions, { type SelectedFilter } from "./components/FilterOptions";
import { useActiveTab, type TabKeys } from "./hooks";
import { ExportReportModal } from "./modals/ExportReportModal";
import { Section } from "./Section";
import { mapSelectedFilters, toastStyle } from "./utils";

const PageTitleStyled = styled(PageTitle)`
  align-items: center;
`;

const reportViewNameMap = {
  overview: "travel-report-overview",
  airfare: "travel-report-airfare",
  car: "travel-report-vehicleRental",
  hotel: "travel-report-hotel",
};

const Page = () => {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isLoadingExport, setIsLoadingExport] = useState(false);
  const [openExportModal, setOpenExportModal] = useState(false);
  const [defaultView, setDefaultView] = useState("Default view");
  const [filterParameters, setFilterParameters] = useState<SelectedFilter[]>([]);

  const {
    organization: { ID: orgId },
    ID: userId,
  } = useContext<IAuthUser>(AuthUserContext);

  const { data: userInfo } = useQuery(GET_INSIGHTS_VIEWER_OF, {
    variables: {
      id: userId,
    },
  });

  const insightsViewerOf = userInfo?.user?.insightsViewerOf;

  if (!orgId) throw new Error("Organization ID is missing");
  const hasTravelInsights = useHasTravelInsights();
  const tab = useActiveTab();

  const [, upsertAsyncJob] = useAsyncJobs();

  const { data: views } = useTanstackQuery<View[]>({
    queryKey: getViewQueryKey({ orgId, userId }),
    queryFn: getViews,
  });

  const viewsRef = useRef(views);
  viewsRef.current = views;
  useEffect(() => {
    if (viewsRef.current?.[0]) {
      const { startDate: viewStartDate, endDate: viewEndDate, name } = viewsRef.current[0];
      setDefaultView(name);
      setStartDate(viewStartDate);
      setEndDate(viewEndDate);
    }
  }, []);

  const viewFilters: ViewFilter[] = useMemo(
    () => mapSelectedFilters(filterParameters),
    [filterParameters],
  );

  const queryClient = useQueryClient();
  const prefetch = useCallback(
    (activeTab: TabKeys) => {
      if (!endDate || !startDate) return;
      void queryClient.prefetchQuery({
        queryKey: getTravelInsightsQueryKey({
          orgId,
          userId,
          tab: activeTab,
          startDate,
          endDate,
          filterParameters: viewFilters,
        }),
        queryFn: () =>
          getTravelInsights({
            startDate,
            tab: activeTab,
            endDate,
            filterParameters: viewFilters,
          }),
      });
    },
    [queryClient, orgId, userId, startDate, endDate, viewFilters],
  );

  useEffect(() => {
    if (tab !== "overview") {
      prefetch("overview");
    }
    if (tab !== "airfare") {
      prefetch("airfare");
    }
    if (tab !== "hotel") {
      prefetch("hotel");
    }
    if (tab !== "car") {
      prefetch("car");
    }
  }, [prefetch, tab]);

  const { data, isLoading } = useTanstackQuery({
    queryKey: getTravelInsightsQueryKey({
      orgId,
      userId,
      tab,
      startDate,
      endDate,
      filterParameters: viewFilters,
    }),
    enabled: hasTravelInsights && !!startDate && !!endDate,
    queryFn: () =>
      getTravelInsights({
        startDate,
        tab,
        endDate,
        filterParameters: viewFilters,
      }),
    onError: () => {
      toast.error("Failed to fetch Travel Insights", {
        icon: <Icon name="CircleAlert" size="small" color="text-50" background="danger-600" />,
        ...toastStyle,
      });
    },
  });

  const { data: fields } = useTanstackQuery({
    queryKey: getFieldsQueryKey({ orgId, userId }),
    queryFn: getFields,
  });

  const filteredFields = fields?.filter(
    (field) =>
      (field.uiType === "input-dropdown-list-search" || field.uiType === "input-dropdown-list") &&
      (field.property.startsWith("customFields") || field.property === "costCenterID"),
  );

  const handleDateRangeSelect = useCallback((range?: DateRange) => {
    const formattedStartDate = range?.from?.toISOString().split("T")[0];
    const formattedToDate = range?.to?.toISOString().split("T")[0];
    if (formattedStartDate) setStartDate(formattedStartDate);
    if (formattedToDate) setEndDate(formattedToDate);
  }, []);

  const toggleExportModal = useCallback(() => {
    setOpenExportModal((prev) => !prev);
  }, []);

  const handleExportReport = useCallback(
    async (name: string, format: string) => {
      const start = dayjs.tz(startDate, comdataTZ).startOf("day").format();
      const end = dayjs.tz(endDate, comdataTZ).endOf("day").format();
      setIsLoadingExport(true);
      const filters = viewFilters.reduce((acc, { property, values }) => {
        if (values.length) {
          acc[property] = { operator: "eq", value: values };
        }
        return acc;
      }, {});
      const variables = {
        name,
        start,
        end,
        filterByDate: "postedDateTime",
        format,
        filePostingDate: "",
        expenseStatuses: ["unsubmitted", "readyToSubmit", "submitted", "approved", "readyToPost"],
        jobType: "insights",
        filter: constructFilterQuery(filters),
        viewName: reportViewNameMap[tab],
      };
      await upsertAsyncJob({
        jobType: ASYNC_JOB.ExpensesExportsInsights,
        variables,
      });
      setIsLoadingExport(false);
      toggleExportModal();
    },
    [endDate, startDate, tab, toggleExportModal, upsertAsyncJob, viewFilters],
  );

  return (
    <div>
      <PageTitleStyled
        actions={[
          <Button
            key="export-travel-insights-btn"
            iconName="Download"
            iconPosition="left"
            shape="rectangular"
            size="large"
            text="Export"
            variant="secondary"
            onClick={toggleExportModal}
          >
            Export
          </Button>,
        ]}
      >
        Travel
      </PageTitleStyled>
      <div className="flex w-full flex-wrap items-start gap-4">
        <FilterOptions
          fields={filteredFields ?? []}
          views={views ?? []}
          defaultView={defaultView}
          insightsViewerOf={insightsViewerOf}
          setDefaultView={setDefaultView}
          onDateRangeSelect={handleDateRangeSelect}
          orgId={orgId}
          userId={userId}
          startDate={startDate}
          endDate={endDate}
          setFilterParameters={setFilterParameters}
          selectedFilters={filterParameters}
          setStartDate={setStartDate}
          setEndDate={setEndDate}
        />
      </div>
      <div className="my-3 h-[1px] w-full bg-neutrals-300" />
      <Section data={data} isLoading={isLoading} />
      <ExportReportModal
        open={openExportModal}
        closeModal={toggleExportModal}
        onSave={handleExportReport}
        isLoading={isLoadingExport}
      />
    </div>
  );
};

export default Page;
