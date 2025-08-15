import { useRef, useState, type ReactNode } from "react";
import gql from "graphql-tag";
import { Mutation, type MutationFunction, type OperationVariables } from "react-apollo";
import styled from "styled-components";

import { Button, Form, Modal, Notifier } from "@core/ui-legacy";
import { convertToDollars, convertToPennies } from "@core/ui-legacy/utils";

import {
  CREATE_CARD_APPROVAL_REQUEST,
  UPDATE_CARD_APPROVAL_REQUEST,
} from "../../../services/graphql/mutations";
import { getCardProgram, getShippingAddressForCard } from "../../../utils";
import CardDetailsStep from "../IssueNewCardComponents/CardDetailsStep";
import ReviewCardStep from "../IssueNewCardComponents/ReviewCardStep";
import SelectCardType from "../IssueNewCardComponents/SelectCardType";
import {
  IssueCardCloseIcon as RequestCardCloseIcon,
  IssueCardHeaderModal as RequestCardHeaderModal,
  StepItem,
  StepItemWrapper,
  StepsWrapper,
  StepTitle,
} from "../IssueNewCardComponents/styles";
import type { CardApprovalRequestForm, CardApprovalRequestModalV2Props } from "./types";
import { MODAL_BUTTON_NAMES, MODAL_STEPS } from "./utils";

export const GET_USER_CARD_ORDERING = gql`
  query user($id: ID!) {
    user(id: $id) {
      ID
      cardOrdering {
        status
        cardApprovalRequestID
      }
    }
  }
`;

const StyledModal = styled(Modal)`
  width: 665px !important;

  .ant-modal-header {
    margin-bottom: 1rem;
  }
`;

const CardApprovalRequestModalV2 = ({
  user,
  authUser,
  form,
  cardRequest,
  onCancel,
  refetchQuery,
  onOk,
}: CardApprovalRequestModalV2Props): ReactNode => {
  const {
    organization: { cardPrograms, shippingAddress },
  } = authUser;

  const selectedCardProgram = cardPrograms && getCardProgram(cardPrograms);
  const shippingAddressForCard = getShippingAddressForCard(
    shippingAddress,
    selectedCardProgram,
    user.billingAddress,
  );
  const query = refetchQuery ?? {
    query: GET_USER_CARD_ORDERING,
    variables: {
      id: user.ID,
    },
  };
  const isEdit = Boolean(cardRequest);

  const [currentStep, setCurrentStep] = useState(isEdit ? 1 : 0);

  const [formData, setFormData] = useState<CardApprovalRequestForm>(
    cardRequest
      ? {
          limit: convertToDollars(cardRequest.limit),
          cardHolderFirstName: user?.firstName,
          cardHolderLastName: user?.lastName,
          cardHolderFullName: user?.fullName,
          cardHolderID: user?.ID,
          cardType: cardRequest.cardFormat || null,
          customFirstName: cardRequest.firstName || null,
          customLastName: cardRequest.lastName || null,
          purpose: cardRequest.purpose || null,
        }
      : {
          limit: null,
          cardHolderFirstName: user?.firstName,
          cardHolderLastName: user?.lastName,
          cardHolderFullName: user?.fullName,
          cardHolderID: user?.ID,
          cardType: null,
          customFirstName: null,
          customLastName: null,
          purpose: null,
        },
  );

  const childRef = useRef<{
    handleUpdateStep: (requestCardApproval?: () => void) => void;
  }>();

  const handleCreateOrUpdateCardRequest = (
    executeMutation: MutationFunction,
    values: OperationVariables,
  ) => {
    const { address, city, state, postalCode } = shippingAddressForCard;
    const { userID, shippingMethod, cardFormat, firstName, lastName, purpose } = values;

    const input: OperationVariables = {
      requestor: authUser.ID,
      cardInfo: {
        limit: convertToPennies(values.cardLimit),
        shippingMethod,
        userID: user.ID || userID,
        cardProgramInstanceID: selectedCardProgram.ID,
        cardFormat,
        firstName,
        lastName,
        address: {
          address,
          city,
          state,
          postalCode,
          country: "USA",
        },
      },
    };

    if (purpose) input.purpose = purpose;
    if (cardRequest) {
      executeMutation({ variables: { cardRequestID: cardRequest.ID, input } });
    } else {
      executeMutation({ variables: { input } });
    }
  };

  const handleSelectCardTypeNext = (requestCardApproval?: () => void) => {
    if (!childRef.current) return;

    if (requestCardApproval) {
      childRef.current.handleUpdateStep(requestCardApproval);
    } else {
      childRef.current.handleUpdateStep();
    }
  };

  const handleRequestCardSuccess = (name: string) => {
    if (onOk) onOk(name);
    onCancel();
    Notifier.notification({
      type: "success",
      message: `Card requested to ${name}`,
      description: `New CenterCard requested for ${name}.`,
    });
  };

  const handleRequestCardError = () => {
    onCancel();
    Notifier.notification({
      type: "error",
      message: `Error`,
      description: `There was an error in processing your card request. Please try again.`,
    });
  };

  const wizardSteps = [
    {
      content: (
        <SelectCardType
          updateStep={setCurrentStep}
          currentStep={currentStep}
          setFormData={setFormData}
          title={MODAL_STEPS.CARD_REQUEST_TYPE}
        />
      ),
      title: MODAL_STEPS.CARD_TYPE,
      footer: [],
    },
    {
      content: (
        <CardDetailsStep
          updateStep={setCurrentStep}
          currentStep={currentStep}
          formData={formData}
          setFormData={setFormData}
          ref={childRef}
          title={MODAL_STEPS.REQUEST_DETAILS}
          isCardholderEditable={false}
          withPurposeField
        />
      ),
      title: MODAL_STEPS.DETAILS,
      footer: [
        <Button type="cancel" key="back" onClick={() => setCurrentStep(currentStep - 1)}>
          {MODAL_BUTTON_NAMES.BACK}
        </Button>,
        <Button key="submit" onClick={() => handleSelectCardTypeNext()} type="primary">
          {MODAL_BUTTON_NAMES.NEXT}
        </Button>,
      ],
    },
    {
      content: (
        <ReviewCardStep
          authUser={authUser}
          form={form}
          formData={formData}
          ref={childRef}
          handleRequest={handleCreateOrUpdateCardRequest}
          description={MODAL_STEPS.REVIEW_DETAILS}
          withPurposeField
        />
      ),
      title: MODAL_STEPS.REVIEW,
      footer: [
        <Button type="cancel" key="back" onClick={() => setCurrentStep(currentStep - 1)}>
          {MODAL_BUTTON_NAMES.BACK}
        </Button>,
        <Mutation
          mutation={isEdit ? UPDATE_CARD_APPROVAL_REQUEST : CREATE_CARD_APPROVAL_REQUEST}
          refetchQueries={[query]}
          onCompleted={() => {
            handleRequestCardSuccess(user.fullName);
          }}
          onError={() => {
            handleRequestCardError();
          }}
        >
          {(requestCard, { loading }) => (
            <Button
              key="submit"
              onClick={() => handleSelectCardTypeNext(requestCard)}
              type="primary"
              disabled={loading}
              loading={loading}
            >
              {isEdit ? MODAL_BUTTON_NAMES.SAVE_CHANGES : MODAL_BUTTON_NAMES.SEND_REQUEST}
            </Button>
          )}
        </Mutation>,
      ],
    },
  ];

  const renderWizard = () => wizardSteps[currentStep]?.content;

  const handleSetCurrentStep = (step: number) => {
    if (step >= 0 && step <= currentStep) {
      setCurrentStep(step);
    }
  };

  const renderModalTitle = () => (
    <RequestCardHeaderModal>
      <StepsWrapper>
        {wizardSteps.map((step, index) => (
          <StepItemWrapper key={step.title} onClick={() => handleSetCurrentStep(index)}>
            <StepItem isActive={currentStep === index}>{index + 1}</StepItem>
            <StepTitle isActive={currentStep === index}>{step.title}</StepTitle>
          </StepItemWrapper>
        ))}
      </StepsWrapper>
      <RequestCardCloseIcon onClick={onCancel} />
    </RequestCardHeaderModal>
  );

  const renderModalFooter = () => wizardSteps[currentStep]?.footer;

  return (
    <div>
      <StyledModal
        visible
        title={renderModalTitle()}
        footer={renderModalFooter()}
        cancelButtonProps={{
          type: "cancel",
        }}
        okButtonProps={{
          type: "primary",
        }}
      >
        {renderWizard()}
      </StyledModal>
    </div>
  );
};

export default Form.create<CardApprovalRequestModalV2Props>()(CardApprovalRequestModalV2);
