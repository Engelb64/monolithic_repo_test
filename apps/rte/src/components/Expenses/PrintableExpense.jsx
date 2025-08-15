import { Fragment, memo, useContext, useMemo } from "react";
import get from "lodash/get";
import keyBy from "lodash/keyBy";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Col, FormattedNumber, Row } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import Logo from "../../assets/imgs/centercardlogo.svg?react";
import AuthUserContext from "../../common/contexts/AuthUserContext";
import { userHasFeatures } from "../../common/userHasFeatures";
import { browserDetection, getFormattedDate as getFormattedDateUtils } from "../../utils";
import featureFlags from "../../utils/featureFlags";
import PdfLoaderForPrint from "../Receipt/PdfLoaderForPrint";

const orderableFields = new Set(["attendees", "purpose", "notes", "expenseTypeID", "costCenterID"]);

const cardFormatMap = {
  virtual: "Virtual Card",
  physical: "Physical Card",
};

const getValue = (expense, property) => {
  const propsOverride = {
    expenseTypeID: "expenseType.name",
    costCenterID: "costCenter.name",
  };
  const prop = propsOverride[property] ?? property;
  const value = get(expense, prop) ?? "None specified";

  if (prop === "attendees" && Array.isArray(value) && value.length) {
    return value.map(({ fullName }) => fullName).join(", ");
  }
  return value;
};

const getTransactionType = (expense) => {
  if (expense.card || !expense.isOOP) {
    return expense.isPersonal ? "CenterCard (Personal)" : "CenterCard";
  }

  return expense.isPersonal ? "Reimbursable (Personal)" : "Reimbursable";
};

const getFormattedDate = (value) => getFormattedDateUtils(value, "MM/DD/YYYY h:mm A");

export const Page = styled.div`
  padding: 0 2.5rem;
  background-color: white;
  height: 100%;
  width: 100%;
  box-shadow:
    100px 50vh white,
    -10rem 50vh 0 white;
  break-after: page;

  @media print {
    * {
      font-family:
        "Whitney A",
        "Whitney B",
        system-ui,
        -apple-system,
        BlinkMacSystemFont,
        "Segoe UI",
        Roboto,
        Oxygen,
        Ubuntu,
        Cantarell,
        "Fira Sans",
        "Droid Sans",
        "Helvetica Neue",
        sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      background-color: white;
    }
    tfoot: {
      display: table-footer-group;
    }
    thead: {
      display: table-header-group;
    }
  }
`;

const PageContainer = styled.table`
  width: 100%;
  height: 100%;
  min-height: 70vh;

  tbody > tr > td {
    width: 100%;
    height: 100%;
    vertical-align: top;
  }
`;

// safari wants container to control dimensions
// other browsers seem happy to do it for themselves
const PrimaryReceiptImageContainer = sansProps(styled, { isSafari: true })("div")`
	${({ isSafari }) =>
    isSafari
      ? ` 
		height: 50%;
		> img {
			height: 75%;
		}
	`
      : ``}
`;

const PrimaryReceiptImage = styled.img`
  display: block;
  height: 50%;
  margin: 2.1875rem auto;
  text-align: center;
`;

// Position Full page receipts in more natural looking way
const ReceiptContainer = styled.div`
  height: 90%;
  width: 100%;
  position: relative;
`;

const ReceiptImage = styled.img`
  display: block;
  max-height: 90%;
  max-width: 90%;
  width: auto;
  height: auto;
  position: absolute;
  inset: 0;
  margin: auto;
`;

const Footer = styled.div`
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  width: 100%;
  background-color: white;
  color: ${Colors.monumental};
  padding: 0.5rem 2.5rem;
`;

const FooterLogo = styled(Logo)`
  .st0 {
    fill: #001c3d;
  }

  height: 1rem;
  margin-bottom: 0.3125rem;
  opacity: 0.2;
`;

const CenterLink = styled(Col)`
  font-size: 0.5rem;
  font-weight: 325;
  line-height: 0.75rem;
  letter-spacing: -0.015rem;
`;

const FooterContent = styled(Row)`
  padding: 0 0.75rem;
`;

const Divider = styled.hr`
  margin: 1rem 0;
  display: block;
  height: 1px;
  border: 0;
  border-top: 1px solid ${Colors.fog_gray};
  padding: 0;
`;

const TransactionCol = styled(Col)`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  color: ${Colors.monumental};
  font-size: 0.75rem;
  font-weight: 350;
  line-height: 1.25rem;

  div {
    color: #001c3d;
    font-weight: 700;
    font-size: 1.125rem;
    line-height: 1.5rem;
  }
`;

const AmountCol = styled(Col)`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  color: ${Colors.monumental};
  font-size: 0.5625rem;
  font-weight: 350;
  line-height: 0.75rem;
  letter-spacing: -0.015rem;

  div {
    color: #001c3d;
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.5rem;
  }
`;

const NameCol = styled(Col)`
  color: ${Colors.monumental};
  font-size: 0.5625rem;
  font-weight: 350;
  line-height: 0.75rem;
  letter-spacing: -0.015rem;
`;

const ValueCol = styled(Col)`
  color: #001c3d;
  font-size: 0.625rem;
  font-weight: 325;
  line-height: 0.75rem;
  letter-spacing: -0.015rem;
`;

const RowStyled = styled(Row)`
  :not(:last-child) {
    padding-bottom: 0.75rem;
  }
`;

/**
 * Render a receipt Image
 * @param {object} receiptObj - Object representing receipt
 * @param {number} i - number used to key iterables
 * @param  {boolean} [asPage] - if receipt should fit to full page or default to primary page size
 */

const renderReceipt = (receiptObj, i, asPage) => {
  const isSafari = browserDetection() === "Safari";
  const receiptElementId = `receipt-${i}`;

  if (asPage) {
    return (
      <ReceiptContainer>
        <ReceiptImage
          id={receiptElementId}
          data-testid={receiptElementId}
          key={receiptElementId}
          src={receiptObj.resource.src}
        />
      </ReceiptContainer>
    );
  }

  return (
    <PrimaryReceiptImageContainer isSafari={isSafari}>
      <PrimaryReceiptImage
        id={receiptElementId}
        data-testid={receiptElementId}
        key={receiptElementId}
        src={receiptObj.resource.src}
      />
    </PrimaryReceiptImageContainer>
  );
};

const Header = ({ expense, isSplit }) => (
  <div>
    <Row type="flex" align="top">
      <TransactionCol span={12}>
        {`Transaction ${isSplit ? "(Split expense)" : ""}`}
        <div>{expense?.merchant?.name ?? " "}</div>
      </TransactionCol>
      <AmountCol span={12}>
        Amount
        <div>
          <FormattedNumber
            value={expense.amount}
            styling={{ fontSize: "1rem", fontWeight: "normal" }}
          />
        </div>
      </AmountCol>
    </Row>
    <Divider />
  </div>
);

const DataRow = ({ name, value }) => (
  <RowStyled>
    <NameCol span={4}>{name}</NameCol>
    <ValueCol span={20}>{value}</ValueCol>
  </RowStyled>
);

const Content = ({ children }) => (
  <tbody>
    <tr>
      <td>{children}</td>
    </tr>
  </tbody>
);

const FooterPlaceholder = () => (
  <tfoot>
    <tr>
      <td>
        <div style={{ height: "4.5rem" }} />
      </td>
    </tr>
  </tfoot>
);

const HeaderPlaceholder = () => (
  <thead>
    <tr>
      <td>
        <div style={{ height: "2.5rem" }} />
      </td>
    </tr>
  </thead>
);

const renderFooter = () => (
  <Footer>
    <Divider />
    <FooterContent type="flex" align="top">
      <CenterLink span={8}>getcenter.com</CenterLink>
      <Col span={8}>
        <Row type="flex" align="top" justify="center">
          <FooterLogo role="img" aria-label="Center" />
        </Row>
      </Col>
      <Col span={8} />
    </FooterContent>
  </Footer>
);

const PrintableExpense = memo(({ expense: expenseOriginal, customFields, forms, isSplit }) => {
  const { toggles } = useContext(AuthUserContext);
  const expense = useMemo(() => {
    let expenseFields = expenseOriginal.customFields;
    try {
      expenseFields = JSON.parse(expenseFields);
    } catch {
      // just ignore it
    }
    return {
      ...expenseOriginal,
      customFields: expenseFields,
    };
  }, [expenseOriginal]);
  const expenseFormFields = useMemo(() => {
    let form;
    switch (true) {
      case expense.isPersonal: {
        form = forms.find((item) => item.name.startsWith("Personal"));
        break;
      }
      case expense.isMileage: {
        form = forms.find((item) => item.name.startsWith("Mileage"));
        break;
      }
      default: {
        form = forms.find((item) => !item.formSelectionConditions);
        break;
      }
    }

    if (!form) return [];

    const fieldsMap = keyBy(customFields, "ID");

    const formFields = form.fields.filter((field) => {
      const expenseField = fieldsMap[field.referenceID || field.ID];
      if (!expenseField) return false;

      return (
        orderableFields.has(expenseField.property) ||
        expenseField.property?.startsWith("customFields")
      );
    });

    return formFields;
  }, [expense, forms, customFields]);
  /**
   * Render a receipt on whole page
   * @param {object} receiptObj - object representing a receipt
   * @param {number} i - order or receipt, order should not change, so usable as part of key
   * @returns {Component}
   */

  const renderReceiptPage = (receiptObj, i) => {
    const receiptElementId = `receipt-pdf`;
    if (receiptObj.type === "pdf") {
      return (
        <Page key={`receipt-page-${i}`}>
          <PdfLoaderForPrint
            id={receiptElementId}
            data-testid={receiptElementId}
            src={receiptObj.resource}
          />
        </Page>
      );
    }

    return (
      <Page key={`receipt-page-${i}`}>
        <PageContainer>
          <HeaderPlaceholder />
          <Content>
            <Header {...{ expense, isSplit }} />
            {renderReceipt(receiptObj, i, true)}
          </Content>
        </PageContainer>
        {renderFooter()}
      </Page>
    );
  };

  if (expense.splits?.length) {
    return (
      <Fragment key={expense.ID}>
        {expense.splits.map((split) => {
          // merge expense and split to get results
          split = { ...expense, ...split, splits: null };
          return (
            <PrintableExpense
              expense={split}
              isSplit
              key={split.ID}
              forms={forms}
              customFields={customFields}
            />
          );
        })}
      </Fragment>
    );
  }

  return (
    <Fragment key={expense.ID}>
      <Page>
        <PageContainer>
          <HeaderPlaceholder />
          <Content>
            <Header {...{ expense, isSplit }} />
            <DataRow name="Transaction Date/Time" value={getFormattedDate(expense.dateTime)} />
            <DataRow
              name="Settled Date/Time"
              value={
                expense.postedDateTime
                  ? getFormattedDate(expense.postedDateTime)
                  : "Pending settlement"
              }
            />
            <DataRow name="Employee" value={expense.user.fullName} />
            {userHasFeatures(toggles, [featureFlags.VIRTUAL_MULTI_CARD]) && !expense.isOOP && (
              <DataRow
                name="Card info"
                value={`${cardFormatMap[expense.card?.cardFormat] ?? cardFormatMap.physical}, ${
                  expense.card?.fullName ?? ""
                } (...${expense.card?.last4 ?? ""})`}
              />
            )}
            <DataRow name="Transaction Type" value={getTransactionType(expense)} />
            <DataRow name="Merchant" value={expense.merchant?.name ?? ""} />
            {expenseFormFields.map((field) => (
              <DataRow key={field.ID} name={field.name} value={getValue(expense, field.property)} />
            ))}
            <DataRow
              name="Approvers"
              value={
                expense.approvers?.map(({ userFullName }) => userFullName).join(", ") ??
                "None specified"
              }
            />
            <Divider />
            <RowStyled gutter={[0, 12]}>
              <NameCol span={24}>Receipts</NameCol>
              <ValueCol span={24}>
                {expense?.receipts?.length
                  ? "See the following pages to view the PDF receipt."
                  : "None specified"}
              </ValueCol>
            </RowStyled>
          </Content>
          <FooterPlaceholder />
        </PageContainer>
        {renderFooter()}
      </Page>
      {expense?.receipts?.map((receipt, i) => renderReceiptPage(receipt, i + 1)) ?? null}
    </Fragment>
  );
});

PrintableExpense.propTypes = {
  expense: PropTypes.object,
  forms: PropTypes.array,
  customFields: PropTypes.array,
  isSplit: PropTypes.bool,
};

Header.propTypes = {
  isSplit: PropTypes.bool,
  expense: PropTypes.object,
};

DataRow.propTypes = {
  name: PropTypes.string,
  value: PropTypes.string,
};

Content.propTypes = {
  children: PropTypes.any,
};

export default PrintableExpense;
