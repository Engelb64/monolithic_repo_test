import { memo, useCallback, useEffect, useRef, useState } from "react";
import gql from "graphql-tag";
import PropTypes from "prop-types";
import { useApolloClient, useQuery } from "react-apollo";
import { useReactToPrint } from "react-to-print";
import styled from "styled-components";

import { Button, Icon } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import useCustomFields from "../../common/useCustomFields";
import { EXPENSE_FORM_FIELD_FRAGMENT } from "../../features/ExpenseFormEditPage";
import { GET_RECEIPTS } from "../../services/graphql/queries";
import { MIME_TYPES } from "../../utils/constants";
import { PdfRenderProvider, useIsPdfLoading } from "../Receipt/PdfRenderProvider";
import { MAX_PDF_SIZE, MaxPrintModal } from "./MaxPrintModal";
import PrintTemplate from "./PrintTemplate";

const GET_EXPENSE_FORMS = gql`
  query expenseForms {
    expenseForms {
      ID
      name
      formSelectionConditions
      fields {
        ...expenseFormField
      }
    }
  }
  ${EXPENSE_FORM_FIELD_FRAGMENT}
`;

const HiddenDiv = styled.div`
  display: none;
`;

const SpinIcon = styled(Icon)`
  font-size: 1rem !important;
  color: ${Colors.link_blue} !important;
  display: inline-block;
`;

const isPdf = (receipt) => receipt.type === MIME_TYPES.pdf;

const PrintButton = ({ expenses, disabled }) => {
  const [decoratedExpenses, setDecoratedExpenses] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isMaxPrintModalOpen, setIsMaxPrintModalOpen] = useState(false);
  const client = useApolloClient();
  const printTemplateRef = useRef(null);
  const { data: forms, loading: areFormsLoading } = useQuery(GET_EXPENSE_FORMS, { skip: disabled });
  const { customFields, loading: areFieldsLoading } = useCustomFields(
    "expenseDetails",
    false,
    disabled,
  );
  const isPdfLoading = useIsPdfLoading();
  const print = useReactToPrint({
    content: () => printTemplateRef.current,
  });

  /**
   * Loads receipts for all passed expenses, and then updates state to
   * pass along to PrintTemplate
   * @async
   * @returns {Promise<Array>}
   */
  const loadReceipts = useCallback(async () => {
    /**
     * Load Receipts for a single expense
     * @async
     * @param {*} exp - Expense Object
     * @returns {Promise<Array>}
     */

    const getReceipts = async (exp) => {
      if (!exp.hasReceipts) return;
      // TODO: on error we should probably just resolve without decorating this will effectively say to retry next time
      const receipt = await client.query({
        query: GET_RECEIPTS,
        variables: {
          expenseId: exp.ID,
          getMapScreenshot:
            exp.isMileage && exp.fields?.mileage?.distanceMode === "Calculate by route",
        },
      });

      const receipts = receipt.data.receipts
        .sort((a, b) => new Date(b.uploadDate) - new Date(a.uploadDate))
        .map((r) => {
          if (isPdf(r)) {
            const fileIdParts = r.fileID.split("/");
            const filename = fileIdParts.at(-1);
            const pdfInfo = {
              name: filename,
              type: "pdf",
              resource: r.URI,
            };

            return pdfInfo;
          }

          const image = new Image(400);
          image.src = r.URI;
          return { type: "image", resource: image };
        });

      exp.receipts = receipts.length ? receipts : undefined;
    };

    // only fetch receipts for those that have not been previous fetched
    const receipts = expenses.map((exp) => {
      // map to a promise to get receipts, or return empty array if rejected (???)
      if (!exp.promise) {
        exp.promise = getReceipts(exp);
      }
      return exp.promise;
    });

    try {
      setIsLoading(true);
      await Promise.all(receipts);
      setDecoratedExpenses(expenses);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  }, [client, expenses]);

  useEffect(() => {
    if (disabled) return;
    // try to preload receipts as added to expenses
    loadReceipts();
  }, [expenses, loadReceipts, disabled]);

  const isLoadingAssets = isLoading || isPdfLoading || areFormsLoading || areFieldsLoading;

  const handlePrint = () => {
    if (expenses?.length > MAX_PDF_SIZE) {
      setIsMaxPrintModalOpen(true);
      return;
    }
    print();
  };

  return (
    <>
      <Button size="large" disabled={isLoadingAssets || disabled} onClick={handlePrint}>
        {isLoadingAssets && <SpinIcon type="loading" />}
        Save as PDF
      </Button>

      <HiddenDiv>
        <PrintTemplate
          ref={printTemplateRef}
          expenses={decoratedExpenses}
          forms={forms?.expenseForms || []}
          customFields={customFields}
        />
      </HiddenDiv>
      <MaxPrintModal
        visible={isMaxPrintModalOpen}
        setIsMaxPrintModalOpen={setIsMaxPrintModalOpen}
      />
    </>
  );
};

PrintButton.propTypes = {
  expenses: PropTypes.array.isRequired,
  disabled: PropTypes.bool,
};

const PdfExport = ({ expenses, disabled }) => (
  <PdfRenderProvider>
    <PrintButton expenses={expenses} disabled={disabled} />
  </PdfRenderProvider>
);

export default memo(PdfExport);

PdfExport.propTypes = {
  expenses: PropTypes.array.isRequired,
  disabled: PropTypes.bool,
};
