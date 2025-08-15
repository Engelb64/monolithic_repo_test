import { useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import PropTypes from "prop-types";
import styled, { css } from "styled-components";

import { useFlag } from "@core/feature-flags/clients";
import { Avatar, FormattedNumber, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { ExpenseBulkActionContext } from "../../../common/ExpenseBulkActionContext";
import { getSpendKPI, getSpendKPIQueryKey } from "../../../services/rest/expenses/api";
import ComponentError from "../../ComponentError";
import SimpleButton from "../../Link";
import DashboardTile from "../DashboardTile";

const DashboardTileStyled = styled(DashboardTile)`
  border-radius: 0.25rem;
  min-height: ${({ $areEntitlementsEnabled }) => ($areEntitlementsEnabled ? "4.75" : "9.25")}rem;

  ${({ $areEntitlementsEnabled }) =>
    $areEntitlementsEnabled &&
    css`
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 1rem 1.5rem;
      gap: 1rem;

      .ant-card-body {
        padding: 0;
      }
    `}

  .ant-card-actions {
    background: transparent !important;

    ${({ $areEntitlementsEnabled }) =>
      $areEntitlementsEnabled
        ? css`
            border: none;
            display: flex;
            gap: 1rem;

            ::before,
            ::after {
              display: none;
            }

            li {
              border: none;
              white-space: nowrap;
              width: 100% !important;
            }
          `
        : css`
            bottom: 0 !important;
            position: absolute !important;
            width: 100% !important;
          `}
  }

  .ant-card-actions > li > span {
    font-size: 1rem;

    ${({ $areEntitlementsEnabled }) =>
      $areEntitlementsEnabled &&
      css`
        button {
          text-decoration-line: underline;
        }
      `}
  }

  .ant-avatar-circle {
    height: 3rem;
    width: 3rem;
  }
`;

const ComponentErrorStyled = styled(ComponentError)`
  .ant-card-body {
    padding: 0 !important;
  }
`;

const AvatarStyled = styled(Avatar)`
  &.ant-avatar.ant-avatar-circle {
    margin-right: 1rem !important;

    ${({ $areEntitlementsEnabled }) =>
      !$areEntitlementsEnabled &&
      css`
        margin-top: -0.5rem !important;
        vertical-align: super;
      `}

    i {
      color: ${Colors.white} !important;
    }
  }
`;

const SpendKPI = ({
  filterQuery,
  priorityRole,
  approvalStatus,
  iconColor,
  iconType,
  icon,
  kpiID,
  kpiLabel,
  tileActions,
}) => {
  const { useOnBulkUpdateHandler } = useContext(ExpenseBulkActionContext);
  const areEntitlementsEnabled = useFlag("release-entitlements");

  const {
    data: spendKPI,
    isLoading: loading,
    isError: error,
    refetch,
  } = useQuery({
    queryKey: getSpendKPIQueryKey({
      viewID: kpiID,
      prioritizeRole: priorityRole,
      approvalStatus,
      filter: filterQuery,
    }),
    queryFn: () =>
      getSpendKPI({
        viewID: kpiID,
        prioritizeRole: priorityRole,
        approvalStatus,
        filter: filterQuery,
      }),
  });

  useOnBulkUpdateHandler({
    key: "spendKPI",
    onUpdate: { id: kpiID, action: refetch },
  });

  const kpiData = !loading && spendKPI ? spendKPI : {};

  const getAvatarContent = () => {
    const transaction = (
      <FormattedNumber value={kpiData.amount || 0} currencyCode={kpiData.currencyCode} />
    );

    return (
      <OverlineLabel
        text={transaction}
        label={`${kpiData.transactionCount} ${kpiLabel}`}
        styleText={
          areEntitlementsEnabled
            ? { fontSize: "1.125rem", whiteSpace: "nowrap" }
            : { fontSize: "2rem", fontWeight: 400 }
        }
        styleLabel={
          areEntitlementsEnabled
            ? { fontSize: "0.75rem", fontWeight: 350, lineHeight: "1.25rem", whiteSpace: "nowrap" }
            : { fontSize: "1rem", fontWeight: 400 }
        }
      />
    );
  };

  return (
    <DashboardTileStyled
      bordered
      loading={loading}
      actions={tileActions?.map(({ label, handler, disabled }) => (
        <SimpleButton
          key={label}
          onClick={handler}
          disabled={disabled}
          styling={{
            textTransform: areEntitlementsEnabled ? "capitalize" : "none",
            cursor: disabled ? "wait" : "pointer",
            opacity: disabled ? 0.4 : 1,
          }}
        >
          {label}
        </SimpleButton>
      ))}
      $areEntitlementsEnabled={areEntitlementsEnabled}
    >
      {error ? (
        <ComponentErrorStyled bordered={false} />
      ) : (
        <AvatarStyled
          icon={iconType ?? icon}
          label={getAvatarContent()}
          styleAvatar={{
            background: iconColor,
            borderColor: iconColor,
          }}
          $areEntitlementsEnabled={areEntitlementsEnabled}
        />
      )}
    </DashboardTileStyled>
  );
};

SpendKPI.propTypes = {
  filterQuery: PropTypes.string,
  priorityRole: PropTypes.string,
  approvalStatus: PropTypes.string,
  kpiID: PropTypes.string,
  kpiLabel: PropTypes.string,
  iconType: PropTypes.string,
  icon: PropTypes.element,
  iconColor: PropTypes.string,
  tileActions: PropTypes.arrayOf(
    PropTypes.shape({ label: PropTypes.string, handler: PropTypes.func }),
  ),
};

export default SpendKPI;
