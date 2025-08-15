import styled, { css } from "styled-components";
import media from "styled-media-query";

import { Col, Row, Table } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { PaginationCss } from "../../common/styles";
import PageTitle from "../../components/PageTitle";
import Section from "../../components/Section";

export const TableCol = styled(Col)`
  flex: 1 !important;
  ${media.lessThan(
    // @ts-expect-error this needs to be looked at
    "1224px",
  )`
    order: 2 !important;
  `};
`;

export const FilterCol = styled(Col)`
  flex: 0 0 400px !important;
  order: 2 !important;
  ${media.lessThan(
    // @ts-expect-error this needs to be looked at
    "1440px",
  )`
    flex: 0 0 300px !important;
  `};
  ${media.lessThan(
    // @ts-expect-error this needs to be looked at
    "1024px",
  )`
    flex: 1 1 100% !important;
    order: 1 !important;
  `};
`;

export const SearchBarRow = styled(Row)`
  padding-top: 0.75rem;
  padding-bottom: 0.75rem;
`;

export const ViewingAsWrapper = styled(Section)`
  margin: 0.875rem 0 !important;
`;

export const PageTitleStyled = styled(PageTitle)<{ $hasDelegates: boolean }>`
  ${({ $hasDelegates }) => ($hasDelegates ? "margin-bottom: 0;" : "")}
`;

export const TableStyled = styled(Table)<{ $virtualMultiCardEnabled: boolean }>`
  && {
    .ant-table-row-level-0 {
      cursor: pointer;
    }

    .ant-table-expanded-row {
      box-shadow:
        0 -9px 0 0 white,
        0 2px 8px 0 rgb(0 0 0 / 12%);

      td {
        padding: 0 !important;
      }
    }

    .ant-table-row-expand-icon {
      display: none !important;
    }
  }

  ${PaginationCss};

  ${({ $virtualMultiCardEnabled }) =>
    $virtualMultiCardEnabled &&
    css`
      .ant-table-thead > tr > th {
        padding-top: 0 !important;
        padding-bottom: 0 !important;
      }

      .ant-pagination-options-size-changer {
        margin-right: 0;
      }

      .ant-pagination:first-child {
        margin-top: 1.25rem !important;
        margin-bottom: 0.375rem;
      }

      .ant-table-title {
        top: -2.375rem;
        padding: 0;
      }

      .ant-table-empty {
        margin-top: 3.625rem;

        .ant-table-placeholder {
          border: none;
          border-radius: 0.5rem;
          background: ${Colors.bg_gray};
          padding: 1.5rem 2rem;

          .ant-empty {
            margin: 0 !important;

            .ant-empty-image {
              svg {
                color: ${Colors.bg_gray};
              }

              padding-bottom: 0.62rem !important;
            }

            .ant-empty-description {
              color: ${Colors.dark_gray};
            }
          }
        }
      }
    `}
`;
