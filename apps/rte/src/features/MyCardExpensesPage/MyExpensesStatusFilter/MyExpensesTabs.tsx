import { useCallback } from "react";

import useMyExpensesStatusFilters from "../hooks/useMyExpensesStatusFilters";
import { Container, TabsStyled } from "./styles";
import type { MyExpensesTabsProps } from "./types";

const MyExpensesTabs = ({ delegateOf, onTabChange, activeTab }: MyExpensesTabsProps) => {
  const { filters, loading } = useMyExpensesStatusFilters(delegateOf);

  const handleTabClick = useCallback(
    (filter: string) => {
      const data = filters?.find((f) => f.key === filter);
      if (!data) {
        return;
      }

      onTabChange(data.filter, data.key);
    },
    [filters, onTabChange],
  );

  if (loading || !filters) {
    return null;
  }

  return (
    <Container>
      <TabsStyled {...{ onTabClick: handleTabClick, activeKey: activeTab }}>
        {filters.map((filter) => (
          <TabsStyled.TabPane
            {...{
              key: filter.key,
              tab: filter.label,
            }}
          />
        ))}
      </TabsStyled>
    </Container>
  );
};

export default MyExpensesTabs;
