import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Mutation } from "react-apollo";

import { Button, Form, Modal, Notifier } from "@core/ui-legacy";

import API from "../../services/rest/api";
import { CARD_TYPE } from "../../utils/constants";
import CardDetailsStep from "./IssueNewCardComponents/CardDetailsStep";
import ReviewCardStep from "./IssueNewCardComponents/ReviewCardStep";
import SelectCardType from "./IssueNewCardComponents/SelectCardType";
import {
  IssueCardCloseIcon,
  IssueCardHeaderModal,
  StepItem,
  StepItemWrapper,
  StepsWrapper,
  StepTitle,
} from "./IssueNewCardComponents/styles";
import { ISSUE_MODAL_BUTTON_NAMES, ISSUE_MODAL_STEPS } from "./IssueNewCardComponents/utils";

const CardModalV2 = ({
  user,
  authUser,
  form,
  onOk,
  onCancel,
  handleRequest,
  mutation,
  query,
  isCardholderEditable = true,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [isBtnDisabled, setIsBtnDisabled] = useState(true);
  const previousActiveElementRef = useRef(null);
  const [formData, setFormData] = useState({
    limit: null,
    cardHolderFirstName: user?.firstName,
    cardHolderLastName: user?.lastName,
    cardHolderFullName: user?.fullName,
    cardHolderID: user?.ID,
    cardType: null,
    customFirstName: null,
    customLastName: null,
  });

  const childRef = useRef();

  useEffect(() => {
    if (!previousActiveElementRef.current) {
      previousActiveElementRef.current = document.activeElement;
    }
  }, []);

  const handleSelectCardTypeNext = (issueCard) => {
    if (issueCard) {
      childRef.current.handleUpdateStep(issueCard);
    } else {
      childRef.current.handleUpdateStep();
    }
  };

  const handleIssueCardSuccess = () => {
    const element = previousActiveElementRef.current;
    onCancel();
    if (element && document.body.contains(element)) {
      setTimeout(() => {
        if (element && document.body.contains(element)) {
          element.focus();
        }
      }, 100);
    }
    Notifier.notification({
      type: "success",
      message: `Cards successfully issued`,
      description: `Your cardholder will be sent a notification about their new card.`,
    });
    const isVirtual = formData.cardType === CARD_TYPE.VIRTUAL;
    if (isVirtual) {
      void API.sendIssueVCEmail(user?.ID || formData?.userID);
    }
    if (onOk) onOk(user.fullName, isVirtual);
  };

  const handleIssueCardError = () => {
    const element = previousActiveElementRef.current;
    onCancel();
    if (element && document.body.contains(element)) {
      setTimeout(() => {
        if (element && document.body.contains(element)) {
          element.focus();
        }
      }, 100);
    }
    Notifier.notification({
      type: "error",
      message: `Error`,
      description: `There was an error in processing your request. Please try again.`,
    });
  };

  const handleCancel = () => {
    const element = previousActiveElementRef.current;
    onCancel();
    if (element && document.body.contains(element)) {
      setTimeout(() => {
        if (element && document.body.contains(element)) {
          element.focus();
        }
      }, 100);
    }
  };

  const wizardSteps = [
    {
      content: (
        <SelectCardType
          updateStep={setCurrentStep}
          currentStep={currentStep}
          setFormData={setFormData}
        />
      ),
      title: ISSUE_MODAL_STEPS.CARD_TYPE,
      footer: [],
    },
    {
      content: (
        <CardDetailsStep
          updateStep={setCurrentStep}
          currentStep={currentStep}
          form={form}
          formData={formData}
          setFormData={setFormData}
          ref={childRef}
          setIsBtnDisabled={setIsBtnDisabled}
          isCardholderEditable={isCardholderEditable}
        />
      ),
      title: ISSUE_MODAL_STEPS.DETAILS,
      footer: [
        <Button type="cancel" key="back" onClick={() => setCurrentStep(currentStep - 1)}>
          {ISSUE_MODAL_BUTTON_NAMES.BACK}
        </Button>,
        <Button
          key="submit"
          onClick={() => handleSelectCardTypeNext()}
          type="primary"
          disabled={isBtnDisabled}
        >
          {ISSUE_MODAL_BUTTON_NAMES.NEXT}
        </Button>,
      ],
    },
    {
      content: (
        <ReviewCardStep
          authUser={authUser}
          form={form}
          formData={formData}
          setFormData={setFormData}
          ref={childRef}
          handleRequest={handleRequest}
          mutation={mutation}
          query={query}
          user={user}
        />
      ),
      title: ISSUE_MODAL_STEPS.REVIEW,
      footer: [
        <Button type="cancel" key="back" onClick={() => setCurrentStep(currentStep - 1)}>
          {ISSUE_MODAL_BUTTON_NAMES.BACK}
        </Button>,
        <Mutation
          mutation={mutation}
          refetchQueries={[query]}
          awaitRefetchQueries
          onCompleted={() => {
            handleIssueCardSuccess();
          }}
          onError={() => {
            handleIssueCardError();
          }}
        >
          {(issueCard, { loading }) => (
            <Button
              key="submit"
              onClick={() => handleSelectCardTypeNext(issueCard)}
              type="primary"
              disabled={loading}
              loading={loading}
            >
              {ISSUE_MODAL_BUTTON_NAMES.ISSUE_CARD}
            </Button>
          )}
        </Mutation>,
      ],
    },
  ];

  const renderWizard = () => wizardSteps[currentStep].content;

  const handleSetCurrentStep = (step) => {
    if (step >= 0 && step <= currentStep) {
      setCurrentStep(step);
    }
  };

  const renderModalTitle = () => (
    <IssueCardHeaderModal>
      <StepsWrapper as="ol">
        {wizardSteps.map((step, index) => {
          const isCompletedStep = index < currentStep;
          const isCurrentStep = index === currentStep;
          let ariaLabelText = `${step.title}, pending`;
          if (isCurrentStep) {
            ariaLabelText = `${step.title}, current step`;
          } else if (isCompletedStep) {
            ariaLabelText = `${step.title}, completed`;
          }
          return (
            <StepItemWrapper key={step.title} as="li" onClick={() => handleSetCurrentStep(index)}>
              <StepItem
                isActive={currentStep === index}
                aria-current={isCurrentStep ? "step" : undefined}
                aria-label={ariaLabelText}
              >
                {index + 1}
              </StepItem>
              <StepTitle isActive={currentStep === index}>{step.title}</StepTitle>
            </StepItemWrapper>
          );
        })}
      </StepsWrapper>
      <IssueCardCloseIcon
        onClick={handleCancel}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            handleCancel();
          }
        }}
        aria-label="Close"
      />
    </IssueCardHeaderModal>
  );

  const renderModalFooter = () => wizardSteps[currentStep].footer;

  return (
    <div>
      <Modal visible width="665px" title={renderModalTitle()} footer={renderModalFooter()}>
        {renderWizard()}
      </Modal>
    </div>
  );
};

CardModalV2.propTypes = {
  user: PropTypes.object.isRequired,
  authUser: PropTypes.object,
  form: PropTypes.object,
  onOk: PropTypes.func,
  onCancel: PropTypes.func,
  handleRequest: PropTypes.func,
  mutation: PropTypes.object,
  query: PropTypes.object,
  isCardholderEditable: PropTypes.bool,
};

export default Form.create()(CardModalV2);
