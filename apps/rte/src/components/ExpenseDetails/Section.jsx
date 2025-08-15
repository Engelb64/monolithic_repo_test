import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Heading, Inline } from "@core/ui-legacy";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { featureFlags } from "../../utils/featureFlags";
import { DefaultExpenseDetailsSectionHeader } from "../Expenses/DefaultExpenseDetailsSectionHeader";
import DetailsCard from "../Expenses/DetailsCard";
import FormActions from "./FormActions";
import SectionDetails from "./SectionDetails";

const ItemWrapper = styled.div`
  margin-bottom: 1.25rem;
`;

const StyledRightColumn = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
`;

const Section = ({ expense, field }) => {
  const { ID, name, fields } = field;
  const actions = fields.filter((item) => item?.type === "Action" && item?.isVisible);
  const { loadingFieldsRef, prioritizeRole, userHasFeatures } = useContext(ExpenseDetailsContext);

  // We should render DefaultExpenseDetailsSectionHeader for Expense Details section
  return (
    <DetailsCard>
      {ID ? (
        <ItemWrapper>
          <Inline
            right={
              <StyledRightColumn>
                {actions?.length > 0 && (
                  <FormActions
                    actions={actions}
                    obj={expense}
                    showIcons
                    refetchQueries={["expense"]}
                    successMessage="Booking data updated successfully"
                  />
                )}
              </StyledRightColumn>
            }
            left={<Heading as="h4">{name}</Heading>}
          />
        </ItemWrapper>
      ) : (
        <DefaultExpenseDetailsSectionHeader
          expense={expense}
          prioritizeRole={prioritizeRole}
          actions={actions}
          isTravelLoading={
            loadingFieldsRef?.current?.includes("fields.travel.isTravelRelated") &&
            userHasFeatures([featureFlags.TRAVEL_RELATED]) &&
            expense?.fields?.travel?.isTravelRelated
          }
        />
      )}
      <SectionDetails expense={expense} fields={fields} />
    </DetailsCard>
  );
};

Section.propTypes = {
  expense: PropTypes.object,
  field: PropTypes.object,
};

DefaultExpenseDetailsSectionHeader.defaultProps = {
  actions: [],
};

export default Section;
