import styled from "styled-components";

import { Button } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import SearchIcon from "../../assets/imgs/search-icon.svg?react";
import SearchBox from "../../components/SearchBox";

const paginationBtnStyle = `
    background-color: ${Colors.fog_gray};
    border: 1px solid ${Colors.fog_gray};
`;

export const SearchIconStyled = styled(SearchIcon)`
  height: 1rem;
  width: 1rem;
  margin-left: 0.3125rem;
`;

export const Search = styled(SearchBox)`
  .ant-input-suffix {
    color: ${Colors.placeholder_gray};
  }
`;

export const Wrapper = styled.div`
  padding: 0 1rem;
`;
export const Title = styled.h1`
  font-size: 1.75rem;
  font-weight: 600;
  line-height: 2rem;
  margin: 0 0 3rem;
`;
export const Body = styled.div`
  display: flex;
  width: 100%;
  height: 100%;
  padding: 1.75rem;
  box-sizing: border-box;
  align-items: center;
  justify-content: center;
  flex-direction: column;
`;
export const Main = styled.div`
  width: 58rem;
`;
export const SearchBlock = styled.div`
  display: flex;
  width: 100%;
  padding-bottom: 1.5rem;
  align-items: center;
  justify-content: space-between;
  flex-direction: row;
`;
export const SearchField = styled.div`
  width: 17.875rem;

  input {
    border-radius: 2.75rem;
  }
`;
export const ClearFilterWrapper = styled.div`
  flex: 1;
  display: flex;
  justify-content: end;
`;
export const ClearFiltersButton = styled(Button)`
  \ &:not(.ant-btn-background-ghost, [disabled]) {
    color: ${Colors.sky_blue} !important;
    font-size: 1rem;
    padding-right: 0;
    opacity: 0.5;
  }
`;
export const Content = styled.section`
  border: 1px solid ${Colors.lunar_gray};
  width: 100%;
  border-radius: 0.5rem;
  padding: 1.5rem 1rem 0;
  background-color: ${Colors.bg_gray};

  @media (width >= 1005px) and (width <= 1090px) {
    width: 47rem;
  }

  h4 {
    margin-left: 0.5rem;
  }

  .ant-table-content {
    margin: 0;
    padding: 0;
  }

  .ant-table-thead > tr > th {
    padding-left: 0.5rem !important;
    border: none;

    .ant-table-column-title {
      font-weight: 500 !important;
    }
  }

  .ant-table-tbody > tr {
    height: 4.625rem;

    & > td {
      padding-left: 0.5rem !important;
      border-top: 1px solid ${Colors.lunar_gray} !important;

      .ant-badge {
        margin-left: -0.063rem;
      }

      .ant-avatar {
        width: 2.375rem;
        height: 2.375rem;

        .ant-avatar-string {
          top: 0.1rem;
        }
      }
    }

    :hover > td {
      background: ${Colors.lunar_gray} !important;
    }
  }

  .ant-table-placeholder {
    background-color: ${Colors.bg_gray};
    padding-bottom: 1.5rem;
  }

  .ant-pagination:first-child {
    display: none;
  }

  .ant-pagination.ant-pagination {
    margin: 1.5rem 0.5rem 1.5rem 0;

    .ant-pagination-prev > a {
      ${paginationBtnStyle};
      margin-right: 0.188rem;
      border-radius: 0.188rem 0 0 0.188rem;
    }

    .ant-pagination-next > a {
      ${paginationBtnStyle};
      border-radius: 0 0.188rem 0.188rem 0;
    }
  }
`;
export const Subtitle = styled.h4`
  font-size: 1.125rem;
  font-weight: bold;
  line-height: 1.5rem;
  margin: 0;
`;
