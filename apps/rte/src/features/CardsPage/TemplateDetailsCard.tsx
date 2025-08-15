import { useMemo } from "react";
import { useHistory } from "react-router-dom";
import styled from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Button } from "@core/ui";
import { Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { PaginationCss } from "../../common/styles";
import type { CardType } from "../../common/types";
import Table, { type ColumnProps, type PaginationParams } from "../../components/Table";
import { cardHasCustomName } from "../../utils/cards";
import CardholderStyled from "./CardholderStyled";

type CardsTableProps = {
  cards: CardType[];
  error: unknown;
  loading: boolean;
  pagination: PaginationParams;
};

export const TableStyled = styled(Table)`
  .balance-cell {
    & .ant-table-header-column {
      float: right;
    }
  }

  .ant-table-tbody > tr > td {
    border-bottom: 1px solid ${Colors.fog_gray} !important;
    transition: none;
  }

  .ant-table-tbody > tr {
    cursor: default;

    span {
      cursor: inherit !important;
    }
  }

  ${PaginationCss}
  .ant-pagination.ant-table-pagination {
    margin-bottom: 0.25rem;
  }

  .ant-table-thead > tr > th {
    padding-top: 0 !important;
    padding-bottom: 0 !important;
  }

  .ant-checkbox-disabled .ant-checkbox-inner {
    background-color: ${Colors.bg_gray};
  }
`;

const TemplateDetailsCard = ({ cards, loading, error, pagination }: CardsTableProps) => {
  const hasCardManagementEnhancements = useFlag("release-card-management-enhancements");
  const history = useHistory();

  const columns = useMemo<ColumnProps<CardType>[]>(
    () => [
      {
        title: "Cards",
        dataIndex: "cardholder",
        key: "cardholder",
        render: (_, record) => (
          <div className="flex justify-start gap-8 align-middle">
            <CardholderStyled
              card={record}
              hasCustomName={cardHasCustomName(record)}
              hasCardManagementEnhancements={hasCardManagementEnhancements}
            />
          </div>
        ),
      },
      {
        title: "Card Info",
        dataIndex: "last4",
        key: "cardInfo",

        render: (_, record) => `${record.type} (...${record.last4})`,
      },
      {
        title: "Actions",
        key: "actions",
        render: (_, record) => (
          <Button
            variant="link"
            onClick={() => history.push(`/admin/cards/${record.ID}`)}
            onKeyPress={(e: React.KeyboardEvent<HTMLElement>) => {
              if (e.key === "Enter" || e.key === " ") {
                history.push(`/admin/cards/${record.ID}`);
              }
            }}
            text="View card"
          />
        ),
      },
    ],
    [hasCardManagementEnhancements, history],
  );

  return (
    <div className="flex size-full flex-col">
      <Spin spinning={loading}>
        {error ? (
          <div className="text-center text-red-500">Error loading cards</div>
        ) : (
          <TableStyled
            id="cards-table"
            dataSource={cards}
            paginationParams={pagination}
            columns={columns}
            rowKey={(record: CardType) => record.ID}
            loading={loading}
          />
        )}
      </Spin>
    </div>
  );
};

export default TemplateDetailsCard;
