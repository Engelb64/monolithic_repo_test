import { useCallback } from "react";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { Tabs } from "@core/ui-legacy";

import type { TravelInsights } from "../../services/rest/travelInsights/travelInsights";
import { constructRoute, INSIGHTS_TRAVEL_TAB } from "../../utils/routes";
import { Airfare } from "./Airfare";
import { Car } from "./Car";
import { useActiveTab } from "./hooks";
import { Hotel } from "./Hotel";
import { Overview } from "./Overview";

const StyledTabs = styled(Tabs)`
  & > div.ant-tabs-bar {
    border-bottom: 0;
  }
`;

const SectionWrapper = styled.div`
  gap: 1.5rem;
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-template-rows: repeat(4, auto);
`;

export const Section = ({ data, isLoading }: { isLoading: boolean; data?: TravelInsights }) => {
  const history = useHistory();
  const tab = useActiveTab();
  const handleTabChange = useCallback(
    (newTab: string) => {
      history.push(constructRoute(INSIGHTS_TRAVEL_TAB, { tab: newTab }));
    },
    [history],
  );

  return (
    <div>
      <StyledTabs defaultActiveKey={tab} animated destroyInactiveTabPane onChange={handleTabChange}>
        <StyledTabs.TabPane key="overview" tab="Overview" />
        <StyledTabs.TabPane key="airfare" tab="Airfare" />
        <StyledTabs.TabPane key="hotel" tab="Hotel" />
        <StyledTabs.TabPane key="car" tab="Car" />
      </StyledTabs>
      <SectionWrapper>
        {tab === "overview" && <Overview data={data} isLoading={isLoading} />}
        {tab === "airfare" && <Airfare data={data} isLoading={isLoading} />}
        {tab === "hotel" && <Hotel data={data} isLoading={isLoading} />}
        {tab === "car" && <Car data={data} isLoading={isLoading} />}
      </SectionWrapper>
    </div>
  );
};
