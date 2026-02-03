import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useQuery } from "react-apollo";

import Colors from "@core/ui-legacy/themes/colors";

import type { Cardholder } from "../../../common/types";
import type { CardApprovalRequestForm } from "../CardApprovalRequestModalV2/types";
import { GET_CARDHOLDERS } from "./queries";
import {
  CardDescription,
  ChangeNameInputsWrapper,
  ChangeNameInputWrapper,
  ChangeNameWrapper,
  ErrorValidationLabel,
  SelectCardTypeWrapper,
  StyledCardholderP,
  StyledCheckbox,
  StyledCheckboxWrapper,
  StyledInput,
  StyledLabel,
  StyledPurposeInput,
  StyledSelect,
  TitleModalStep,
} from "./styles";
import { ISSUE_MODAL_STEPS, VALIDATION_ERRORS_VC } from "./utils";

type CardDetailsStepProps = {
  currentStep: number;
  formData: CardApprovalRequestForm;
  setFormData: Dispatch<SetStateAction<CardApprovalRequestForm>>;
  updateStep: Dispatch<SetStateAction<number>>;
  isCardholderEditable?: boolean;
  setIsBtnDisabled?: Dispatch<SetStateAction<boolean>>;
  title?: string;
  withPurposeField?: boolean;
};

const CardDetailsStep = forwardRef(
  (
    {
      currentStep,
      updateStep,
      formData,
      setFormData,
      isCardholderEditable,
      setIsBtnDisabled,
      withPurposeField = false,
      title = ISSUE_MODAL_STEPS.DETAILS,
    }: CardDetailsStepProps,
    ref,
  ) => {
    const [amount, setAmount] = useState(formData?.limit || null);
    const [isChecked, setIsChecked] = useState(false);

    const [cardHolder, setCardHolder] = useState({
      ID: formData?.cardHolderID,
      firstName: formData?.cardHolderFirstName,
      lastName: formData?.cardHolderLastName,
      fullName: formData?.cardHolderFullName,
      billingAddress: formData?.billingAddress,
    } as Partial<Cardholder>);

    const [purpose, setPurpose] = useState(formData?.purpose || null);
    const [validationErrors, setValidationErrors] = useState<{
      amount?: boolean;
      firstName?: boolean;
      lastName?: boolean;
      name?: boolean;
      purpose?: boolean;
      userName?: boolean;
    }>({});
    const [touchedFields, setTouchedFields] = useState({
      amount: false,
      userName: false,
      name: false,
      purpose: false,
    });

    useEffect(() => {
      if (
        formData?.customFirstName &&
        formData?.customLastName &&
        `${formData?.customFirstName} ${formData?.customLastName}` !== formData?.cardHolderFullName
      ) {
        setIsChecked(true);
        setCardHolder({
          ID: formData?.cardHolderID,
          firstName: formData?.customFirstName,
          lastName: formData?.customLastName,
          fullName: formData?.cardHolderFullName,
          billingAddress: formData?.billingAddress,
        } as Partial<Cardholder>);
      }
    }, [formData.customFirstName, formData.customLastName, formData]);

    const { data } = useQuery(GET_CARDHOLDERS, {
      fetchPolicy: "network-only",
      notifyOnNetworkStatusChange: true,
    });

    useEffect(() => {
      if (setIsBtnDisabled) {
        setIsBtnDisabled(!amount && !cardHolder);
      }
    }, [amount, cardHolder, setIsBtnDisabled]);

    const filteredUsers = data?.users.items.filter((userItem) => !userItem?.loginRestricted);

    const handleUpdateStep = () => {
      validateFields();
      if (Object.values(validationErrors).every((value) => !value) && amount) {
        updateStep(currentStep + 1);
        setFormData((prevData) => ({
          ...prevData,
          cardHolderFullName: cardHolder.fullName || null,
          cardHolderFirstName: cardHolder.firstName || null,
          cardHolderLastName: cardHolder.lastName || null,
          cardHolderID: cardHolder.ID || null,
          limit: amount,
          customFirstName: cardHolder.firstName || null,
          customLastName: cardHolder.lastName || null,
          userID: cardHolder.ID,
          billingAddress: cardHolder.billingAddress,
          purpose,
        }));
      }
    };
    useImperativeHandle(ref, () => ({
      handleUpdateStep,
    }));
    const validateFields = () => {
      validateAmount();
      validateUserName();
      validateName();
    };
    const handleUpdateValidation = (errors, field) => {
      if (Object.keys(errors).length > 0) {
        setValidationErrors((prevState) => ({
          ...prevState,
          [field]: errors[field],
        }));
      } else {
        setValidationErrors((prevState) => ({
          ...prevState,
          [field]: null,
        }));
      }
    };

    const validateAmount = useCallback(() => {
      const errors: {
        amount?: string;
      } = {};
      const decimalGreaterThanZero = /^\d+\.\d*[1-9]+\d*$/.test(`${amount}`);
      if (amount! <= 0) {
        errors.amount = VALIDATION_ERRORS_VC.EMPTY_AMOUNT;
      }
      if (decimalGreaterThanZero) {
        errors.amount = VALIDATION_ERRORS_VC.INCORRECT_AMOUNT;
      }
      if (amount! > 9999999) {
        errors.amount = VALIDATION_ERRORS_VC.BIG_AMOUNT;
      }
      handleUpdateValidation(errors, "amount");
    }, [amount]);

    const validateUserName = useCallback(() => {
      const errors: {
        userName?: string;
      } = {};
      if (!cardHolder.ID) {
        errors.userName = VALIDATION_ERRORS_VC.EMPTY_SELECT_CARDHOLDER;
      }
      handleUpdateValidation(errors, "userName");
    }, [cardHolder]);

    const validateName = useCallback(() => {
      const errors: {
        firstName?: string;
        lastName?: string;
      } = {};
      const regex = /^[A-Za-z\s]+$/;

      if (isChecked) {
        if (!cardHolder.firstName) {
          errors.firstName = VALIDATION_ERRORS_VC.EMPTY_CUSTOM_FIRST_NAME;
        } else if (!regex.test(cardHolder.firstName)) {
          errors.firstName = VALIDATION_ERRORS_VC.INCORRECT_INPUT_FIRST_NAME;
        } else if (cardHolder.firstName.length > 15) {
          errors.firstName = VALIDATION_ERRORS_VC.FIRST_NAME_LENGTH_ERROR;
        }

        if (!cardHolder.lastName) {
          errors.lastName = VALIDATION_ERRORS_VC.EMPTY_CUSTOM_LAST_NAME;
        } else if (!regex.test(cardHolder.lastName)) {
          errors.lastName = VALIDATION_ERRORS_VC.INCORRECT_INPUT_LAST_NAME;
        } else if (cardHolder.lastName.length > 20) {
          errors.lastName = VALIDATION_ERRORS_VC.LAST_NAME_LENGTH_ERROR;
        }
      }
      handleUpdateValidation(errors, "firstName");
      handleUpdateValidation(errors, "lastName");
    }, [isChecked, cardHolder]);

    useEffect(() => {
      if (touchedFields.userName) {
        validateUserName();
      }
    }, [touchedFields, validateUserName]);

    useEffect(() => {
      if (touchedFields.amount) {
        validateAmount();
      }
    }, [amount, touchedFields, validateAmount]);

    useEffect(() => {
      if (touchedFields.name) {
        validateName();
      }
    }, [touchedFields, validateName]);

    return (
      <SelectCardTypeWrapper $isCardholderEditable={isCardholderEditable}>
        <TitleModalStep>{title}</TitleModalStep>
        <ChangeNameInputWrapper>
          <StyledLabel htmlFor="amount-add-card-input" $required>
            Monthly card limit
          </StyledLabel>

          <StyledInput
            $hasError={!!validationErrors.amount}
            placeholder="Add amount"
            defaultValue={formData?.limit || amount}
            type="number"
            addonAfter="$"
            id="amount-add-card-input"
            aria-label="Monthly card limit – Add amount"
            tabIndex={0}
            onChange={(e) => {
              setAmount(+e.target.value);
              setTouchedFields((prevState) => ({
                ...prevState,
                amount: true,
              }));
            }}
          />
          {validationErrors?.amount && (
            <ErrorValidationLabel htmlFor="amount-add-card-input" role="alert" aria-live="polite">
              {validationErrors.amount}
            </ErrorValidationLabel>
          )}
        </ChangeNameInputWrapper>

        {withPurposeField && (
          <ChangeNameInputWrapper $fullWidth>
            <StyledLabel htmlFor="purpose-input">Purpose</StyledLabel>
            <StyledPurposeInput
              autoSize={{
                minRows: 1,
                maxRows: 4,
              }}
              placeholder="Add a note for the request"
              defaultValue={formData?.purpose || purpose}
              type="text"
              id="purpose-input"
              tabIndex={0}
              onChange={(e) => {
                setPurpose(e.target.value);
                setTouchedFields((prevState) => ({
                  ...prevState,
                  purpose: true,
                }));
              }}
            />
          </ChangeNameInputWrapper>
        )}

        <StyledLabel htmlFor="select-user-add-card" $required={isCardholderEditable}>
          Cardholder
        </StyledLabel>
        {isCardholderEditable ? (
          <StyledSelect
            $hasError={!!validationErrors.userName}
            id="select-user-add-card"
            className="tmc-selector"
            isSearchable
            placeholder="Add user"
            tabIndex={0}
            styles={{
              placeholder: (base) => ({
                ...base,
                color: Colors.placeholder_gray,
              }),
              singleValue: (base) => ({
                ...base,
                color: Colors.midnight,
              }),
            }}
            defaultValue={
              cardHolder.fullName && {
                value: cardHolder.fullName,
                label: cardHolder.fullName,
              }
            }
            options={filteredUsers?.map(
              ({ ID, fullName, firstName, lastName, billingAddress }) => ({
                value: fullName,
                label: fullName,
                firstName,
                lastName,
                ID,
                billingAddress,
              }),
            )}
            components={{
              IndicatorSeparator: () => null,
            }}
            onChange={(e) => {
              const { ID, firstName, lastName, value, billingAddress } = e;
              setCardHolder({
                ID,
                firstName,
                lastName,
                fullName: value,
                billingAddress,
              });
              setTouchedFields((prevState) => ({
                ...prevState,
                userName: true,
              }));
              setValidationErrors({});
            }}
          />
        ) : (
          <StyledCardholderP>{formData?.cardHolderFullName}</StyledCardholderP>
        )}
        {validationErrors?.userName && (
          <ErrorValidationLabel htmlFor="select-user-add-card" role="alert" aria-live="polite">
            {validationErrors.userName}
          </ErrorValidationLabel>
        )}
        <StyledCheckboxWrapper>
          <StyledCheckbox
            type="checkbox"
            id="checkbox-add-card"
            checked={isChecked}
            tabIndex={0}
            onChange={() => {
              setIsChecked(!isChecked);
            }}
          />
          <label htmlFor="checkbox-add-card">Customize the card name</label>
        </StyledCheckboxWrapper>

        {isChecked && (
          <ChangeNameWrapper>
            <CardDescription>
              Changing the name will require you to use the new name instead of the cardholder’s
              name for any purchases or invoices.
            </CardDescription>
            <ChangeNameInputsWrapper>
              <ChangeNameInputWrapper>
                <StyledLabel htmlFor="custom-card-name-first" $required>
                  First name
                </StyledLabel>
                <StyledInput
                  $hasError={!!validationErrors.firstName}
                  placeholder="First name"
                  value={cardHolder.firstName}
                  type="text"
                  required
                  id="custom-card-name-first"
                  tabIndex={0}
                  onChange={(e) => {
                    setCardHolder((prevState) => ({
                      ...prevState,
                      firstName: e.target.value,
                    }));
                    // setName({ first: e.target.value, last: name.last });
                    setTouchedFields((prevState) => ({
                      ...prevState,
                      name: true,
                    }));
                  }}
                />
                {validationErrors?.firstName && (
                  <ErrorValidationLabel
                    htmlFor="custom-card-name-first"
                    role="alert"
                    aria-live="polite"
                  >
                    {validationErrors.firstName}
                  </ErrorValidationLabel>
                )}
              </ChangeNameInputWrapper>
              <ChangeNameInputWrapper>
                <StyledLabel htmlFor="custom-card-name-last" $required>
                  Last name
                </StyledLabel>
                <StyledInput
                  $hasError={!!validationErrors.lastName}
                  value={cardHolder.lastName}
                  placeholder="Last name"
                  type="text"
                  required
                  id="custom-card-name-last"
                  tabIndex={0}
                  onChange={(e) => {
                    setCardHolder((prevState) => ({
                      ...prevState,
                      lastName: e.target.value,
                    }));
                    // setName({ first: name.first, last: e.target.value });
                    setTouchedFields((prevState) => ({
                      ...prevState,
                      name: true,
                    }));
                  }}
                />
                {validationErrors?.lastName && (
                  <ErrorValidationLabel
                    htmlFor="custom-card-name-last"
                    role="alert"
                    aria-live="polite"
                  >
                    {validationErrors.lastName}
                  </ErrorValidationLabel>
                )}
              </ChangeNameInputWrapper>
            </ChangeNameInputsWrapper>
          </ChangeNameWrapper>
        )}
      </SelectCardTypeWrapper>
    );
  },
);

export default CardDetailsStep;
