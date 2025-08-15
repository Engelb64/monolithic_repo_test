import styled from "styled-components";

import SearchIcon from "../../../assets/imgs/search-icon.svg?react";
import SearchBox from "../../../components/SearchBox";

export const SearchBoxStyled = styled(SearchBox)`
  height: 2rem;
  width: 17.875rem;

  .ant-input {
    height: 2rem;
    border-radius: 2.75rem;
    padding: 0.38rem 3.5rem 0.38rem 1rem !important;
  }

  .ant-input-suffix {
    right: 1rem;
  }
`;

export const SearchIconStyled = styled(SearchIcon)`
  height: 1rem;
  width: 1rem;
  margin-left: 0.3125rem;
`;

export const Container = styled.div`
  display: flex;
  justify-content: space-between;
  margin-bottom: 0.75rem;
`;

export const FiltersContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
`;
