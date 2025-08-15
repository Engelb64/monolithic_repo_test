import { useContext, useEffect, useMemo, useState } from "react";
import _ from "lodash";
import PropTypes from "prop-types";
import styled from "styled-components";

import { RoleCode } from "@core/access-checker";
import { Collapse, Inline } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { ExpenseValidationErrors } from "../../utils/expense";
import featureFlags from "../../utils/featureFlags";
import CreateSplitButton from "./CreateSplitButton";
import DeleteSplitModal from "./DeleteSplitModal";
import RemainingBalanceKPI from "./RemainingBalanceKPI";
import SplitDetailsForm from "./SplitDetailsForm";
import SplitHeader from "./SplitHeader";

const { Panel } = Collapse;

const CollapsedStyled = styled(Collapse)`
  .ant-collapse-header {
    padding: 0.5rem 1.5rem 0.5rem 2.5rem !important;

    .anticon {
      left: 1.25rem !important;
    }

    background-color: ${Colors.splits_gray} !important;
    border-radius: 0.5rem !important;
  }

  div[aria-expanded="true"] {
    border-bottom-left-radius: 0 !important;
    border-bottom-right-radius: 0 !important;
  }

  .ant-collapse-item {
    border-bottom: none !important;
    background-color: ${Colors.bg_gray} !important;
    padding-bottom: 1rem;

    :last-child {
      padding-bottom: 0 !important;
    }
  }

  .ant-collapse-content {
    .ant-collapse-content-box {
      padding: 0 !important;
    }
  }
`;
const { SplitAmountAllocationsIncomplete, SplitOnlyOneSplitAdded, SplitsZeroAmount } =
  ExpenseValidationErrors;

const SplitsField = ({ expense, field = {} }) => {
  const { amount, splits, ID: expenseID, hasSplits, merchant, dateTime, fields } = expense;
  const { property } = field;

  const { prioritizeRole, userHasFeatures, form } = useContext(ExpenseDetailsContext);

  const [remainingBalance, setRemainingBalance] = useState(0);
  const [activeKey, setActiveKey] = useState(null);
  const [deleteSplitID, setDeleteSplitID] = useState(null);
  const [splitsLength, setSplitsLength] = useState(null);

  useEffect(
    () => {
      const newRemainingBalance = splits?.length
        ? (amount ?? 0) - (splits?.reduce((total, s) => total + s.amount, 0) ?? 0)
        : 0;
      if (newRemainingBalance !== remainingBalance) {
        setRemainingBalance(newRemainingBalance);
        form.setFieldsValue(
          {
            splits: {
              ...form.getFieldValue("splits"),
              remainingBalance: newRemainingBalance,
            },
          },
          () => {
            form.validateFields(["splits"]);
          },
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [amount, splits, setRemainingBalance, remainingBalance],
  );

  useEffect(
    () => {
      if (!_.isEmpty(splits) && splitsLength !== splits.length) {
        if (splitsLength === null || splitsLength < splits.length) {
          // Detect when new split is added and set active key to expand row
          const splitID = splits.at(-1)?.ID ?? null;
          setTimeout(() => setActiveKey(splitID), 0);
        }
        setSplitsLength(splits.length);
        form.setFieldsValue(
          {
            splits: {
              ...form.getFieldValue("splits"),
              splitsLength: splits.length,
            },
          },
          () => {
            form.validateFields(["splits"]);
          },
        );
      }
      if (splits.length === 0) {
        setSplitsLength(null);
        form.setFieldsValue(
          {
            splits: {
              ...form.getFieldValue("splits"),
              splitsLength: splits.length,
            },
          },
          () => {
            form.validateFields(["splits"]);
          },
        );
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [splits, splitsLength],
  );

  const forexEnabled = userHasFeatures([featureFlags.FOREX_SPLITS]);
  const hideExportSync = prioritizeRole !== RoleCode.FM;
  const amountRaw = fields?.forex?.originatingCurrency?.amountRaw;

  const {
    isForexTransaction,
    defaultFields,
    forexTotal, // minimal info to instantiate split forexField
    foreignCurrencyCode, // foreign currency code used for display purposes
  } = useMemo(() => {
    const forex = fields?.forex;
    // Originating and billing currency can be the same value, and should be considered forex
    // The existence of foreignAmount determines that the expense is a forex transaction
    const foreignAmount = typeof forex?.originatingCurrency?.amountRaw === "number";
    const isForex = !!(forexEnabled && forex && foreignAmount);
    return {
      isForexTransaction: isForex,
      defaultFields: isForex
        ? {
            forex: {
              originatingCurrency: {
                amountRaw: 0,
                name: forex?.originatingCurrency?.name,
              },
              billingCurrency: {
                amountRaw: 0,
                name: forex?.billingCurrency?.name,
              },
              exchangeRate: forex.exchangeRate,
            },
          }
        : null,
      forexTotal: forex?.originatingCurrency?.amountTotal || amountRaw || 0,
      foreignCurrencyCode: forex?.originatingCurrency?.name,
    };
  }, [forexEnabled, fields, amountRaw]);

  const renderCreateSplitButton = () => (
    <CreateSplitButton
      {...{
        expense,
        readyToSplit: !!amount && !!merchant?.name && !!dateTime,
      }}
    />
  );

  const renderSplit = (split) => (
    <Panel
      key={split.ID}
      header={
        <SplitHeader
          {...{
            expense: {
              fields: defaultFields,
              splitID: split.ID,
              ...expense,
              ...split,
            },
            hideExportSync,
            isForexTransaction,
            foreignCurrencyCode,
          }}
        />
      }
    >
      <SplitDetailsForm
        {...{
          splitID: split.ID,
          expense,
          onDeleteSplit: setDeleteSplitID,
          isActive: split.ID === activeKey,
        }}
      />
    </Panel>
  );

  return form.getFieldDecorator("splits", {
    initialValue: { remainingBalance, splitsLength },
    rules: [
      {
        validator: (rule, value, cb) => {
          const errors = [];
          if (value.remainingBalance !== 0) errors.push(SplitAmountAllocationsIncomplete);
          if (value.splitsLength === 1) errors.push(SplitOnlyOneSplitAdded);
          if (value.splitsLength && remainingBalance === 0 && expense.amount === 0)
            errors.push(SplitsZeroAmount);
          cb(errors);
        },
      },
    ],
  })(
    <>
      {hasSplits && (
        <CollapsedStyled
          id={property}
          bordered={false}
          accordion
          activeKey={activeKey}
          onChange={setActiveKey}
        >
          {splits.map(renderSplit)}
        </CollapsedStyled>
      )}
      {hasSplits ? (
        <Inline
          left={renderCreateSplitButton()}
          right={
            <RemainingBalanceKPI
              {...{
                splits,
                isForexTransaction,
                forexTotal,
                foreignCurrencyCode,
                remainingBalance,
                currencyCode: expense.currencyCode,
              }}
            />
          }
        />
      ) : (
        renderCreateSplitButton()
      )}
      {deleteSplitID && (
        <DeleteSplitModal
          {...{
            expenseID,
            splitID: deleteSplitID,
            onCompleted: () => setDeleteSplitID(null),
            onClose: () => setDeleteSplitID(null),
          }}
        />
      )}
    </>,
  );
};

SplitsField.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

export default SplitsField;
