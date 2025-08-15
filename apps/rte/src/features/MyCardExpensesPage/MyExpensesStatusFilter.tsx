import { useCallback } from "react";
import styled from "styled-components";
import media from "styled-media-query";

import { Card, Inline } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ComponentError from "../../components/ComponentError";
import SimpleButton from "../../components/SimpleButton";
import useMyExpensesStatusFilters from "./hooks/useMyExpensesStatusFilters";
import type { MyExpensesStatusFilterProps } from "./types";

const CardStyled = styled(Card)`
  .ant-card-head-title {
    padding-top: 0.75rem !important;
  }

  .ant-card-body {
    padding: 0 0.5rem !important;
    ${media.lessThan("small")`
      padding: 0 !important;
    `};
  }
`;

const Filter = styled.li<{ active: boolean }>`
  border-radius: 4px;
  background-color: ${({ active }) => (active ? Colors.lunar_gray : "transparent")};

  :hover {
    background-color: ${Colors.lunar_gray};
  }
`;

const SimpleButtonStyled = styled(SimpleButton)`
  display: block !important;
  width: 100%;
  padding: 0.5rem 1rem;
  padding-left: ${({ indented }) => (indented ? "1.875rem" : "1rem")};
  margin: 0.125rem 0;
`;

const Count = styled.span`
  background-color: ${Colors.cool_gray};
  padding: 0.125rem 0.375rem;
  border-radius: 4px;
  font-size: 0.75rem;
`;

const MyExpensesStatusFilter = ({ delegateOf, filter, onFilter }: MyExpensesStatusFilterProps) => {
  const { filters, loading, error, refetch } = useMyExpensesStatusFilters(delegateOf);

  const handleOnFilter = useCallback(
    (selectedFilter: string, filterKey: string) => {
      if (onFilter) onFilter(selectedFilter, filterKey);
      refetch();
    },
    [onFilter, refetch],
  );

  if (error) {
    return <ComponentError />;
  }

  return (
    <CardStyled {...{ loading, bordered: false, title: "Expenses" }}>
      <ul>
        {filters?.map((f) => (
          <Filter {...{ key: f.key, active: filter === f.filter }}>
            <SimpleButtonStyled
              {...{
                id: `${f.key}-filter-btn`,
                indented: false,
                onClick: () => handleOnFilter(f.filter, f.key),
              }}
            >
              <Inline
                {...{
                  left: f.label,
                  right: f.showCount && <Count {...{ id: f.key }}>{f.count}</Count>,
                  leftStyle: {
                    maxWidth: "80%",
                  },
                }}
              />
            </SimpleButtonStyled>
          </Filter>
        ))}
      </ul>
    </CardStyled>
  );
};

export default MyExpensesStatusFilter;
