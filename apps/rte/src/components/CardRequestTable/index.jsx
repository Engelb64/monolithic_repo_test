import { useCallback, useEffect, useMemo, useState } from "react";
import { isNil } from "lodash";
import PropTypes, { bool } from "prop-types";
import { useQuery } from "react-apollo";

import { GET_CARD_REQUESTS } from "../../services/graphql/queries";
import { CARD_REQUEST_STATUS } from "../../utils/constants";
import ReviewCardRequestModal from "../ReviewCardRequestModal";
import ReviewCardRequestModalV2 from "../ReviewCardRequestModalV2";
import ActionColumn from "./ActionColumn";
import { removeStaleProcessedRequests } from "./ActionColumn/ReviewActions";
import ActionColumnV2 from "./ActionColumnV2";
import CardRequestForColumn from "./CardRequestForColumn";
import { CARD_REQUEST_TABLE_MODE, MODE_TO_CARD_REQUEST_STATUSES } from "./constants";
import LimitColumn from "./LimitColumn";
import PurposeColumn from "./PurposeColumn";
import RequestedByColumn from "./RequestedByColumn";
import RequestedForColumn from "./RequestedForColumn";
import RequestorColumn from "./RequestorColumn";
import { TableStyled } from "./styles";

const getRowClassName = (cardRequest, mode, virtualMultiCardsEnabled) =>
  cardRequest.processedAt && mode === CARD_REQUEST_TABLE_MODE.REVIEW && !virtualMultiCardsEnabled
    ? "grayed-out-card-request"
    : null;

const cardLimitColumn = (props = {}) => ({
  title: "Card Limit",
  dataIndex: "limit",
  render: (limit) => ({
    children: <LimitColumn {...{ limit }} />,
    props: props.childrenProps,
  }),
  ...props,
});

const getColumns = (mode, virtualMultiCardsEnabled) =>
  virtualMultiCardsEnabled
    ? [
        {
          title: "Card Request",
          className: "p-right-24 p-left-8 fs-10",
          align: "left",
          width: "25%",
          render: (_, cardRequest) => ({
            children: <CardRequestForColumn {...cardRequest} />,
            props: {
              width: "25%",
            },
          }),
        },
        {
          title: "Cardholder",
          align: "left",
          className: "p-right-24 fs-10",
          width: "25%",
          render: (_, cardRequest) => ({
            children: <RequestedByColumn {...cardRequest} />,
            props: {
              width: "25%",
            },
          }),
        },
        cardLimitColumn({
          className: "p-right-24 fs-10",
          align: "left",
          childrenProps: {
            width: "12.5%",
          },
        }),
        {
          title: "Purpose",
          dataIndex: "purpose",
          className: "p-right-24 fs-10 purpose-column",
          align: "left",
          width: "25%",
          render: (purpose) => ({
            children: <PurposeColumn {...{ purpose: purpose?.toString() }} />,
            props: {
              width: "25%",
            },
          }),
        },
        {
          title: mode === CARD_REQUEST_TABLE_MODE.HISTORY ? "Status" : "",
          key: "action",
          className: "p-right-8 fs-10",
          width: "12.5%",
          render: (_, cardRequest) => ({
            children: <ActionColumnV2 {...{ cardRequest, mode }} />,
            props: {
              width: "12.5%",
            },
          }),
        },
      ]
    : [
        {
          title: "Requested By",
          dataIndex: "requestor",
          render: (requestor) => <RequestorColumn {...{ requestor }} />,
        },
        {
          title: "Cardholder",
          dataIndex: "requestedFor.name",
          render: (name) => <RequestedForColumn {...{ name }} />,
        },
        cardLimitColumn(),
        {
          title: "",
          key: "action",
          align: "right",
          render: (_, cardRequest) => (
            <ActionColumn {...{ cardRequest, mode, virtualMultiCardsEnabled }} />
          ),
        },
      ];

const CardRequestTable = ({ mode, virtualMultiCardsEnabled }) => {
  const { data, loading } = useQuery(GET_CARD_REQUESTS, {
    variables: {
      statuses: MODE_TO_CARD_REQUEST_STATUSES[mode],
    },
    fetchPolicy: "cache-and-network",
  });

  const [cardRequestModalInfo, setCardRequestModalInfo] = useState(null);
  const [isModalVisible, setIsModalVisible] = useState(false);

  const columns = useMemo(
    () => getColumns(mode, virtualMultiCardsEnabled),
    [mode, virtualMultiCardsEnabled],
  );

  const handleOk = useCallback(() => {
    setCardRequestModalInfo(null);
  }, []);

  const handleCancel = useCallback(() => {
    closeModal();
  }, []);

  const closeModal = () => {
    setIsModalVisible(false);
    setCardRequestModalInfo(null);
  };

  useEffect(() => {
    setIsModalVisible(!isNil(cardRequestModalInfo?.cardRequestID));
  }, [cardRequestModalInfo]);

  return (
    <>
      <TableStyled
        {...{
          $clickable: mode === CARD_REQUEST_TABLE_MODE.REVIEW,
          dataSource: data?.cardRequests,
          rowKey: "ID",
          loading,
          columns,
          emptyStateParams: { description: "No card requests yet" },
          rowClassName: (cardRequest) =>
            getRowClassName(cardRequest, mode, virtualMultiCardsEnabled),
          onRow: (cardRequest) => ({
            onClick: () => {
              if (
                mode === CARD_REQUEST_TABLE_MODE.REVIEW &&
                cardRequest.status === CARD_REQUEST_STATUS.IN_REVIEW
              ) {
                setCardRequestModalInfo({ cardRequestID: cardRequest.ID });
              }
            },
          }),
        }}
      />
      {virtualMultiCardsEnabled ? (
        <ReviewCardRequestModalV2
          {...cardRequestModalInfo}
          {...{
            onCancel: handleCancel,
            onOk: handleOk,
            onRequestCompleted: closeModal,
            isModalVisible,
          }}
        />
      ) : (
        <ReviewCardRequestModal
          {...cardRequestModalInfo}
          {...{
            onCancel: handleCancel,
            onOk: handleOk,
            onCompleted: removeStaleProcessedRequests,
          }}
        />
      )}
    </>
  );
};

CardRequestTable.propTypes = {
  mode: PropTypes.oneOf(Object.values(CARD_REQUEST_TABLE_MODE)).isRequired,
  virtualMultiCardsEnabled: bool,
};

export default CardRequestTable;
