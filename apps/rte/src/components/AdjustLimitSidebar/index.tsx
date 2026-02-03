import { useCallback, useMemo, useState } from "react";
import gql from "graphql-tag";
import { useMutation } from "react-apollo";

import { Button, Icon, Sidebar, Text } from "@core/ui";
import { convertToDollars, convertToPennies } from "@core/ui-legacy/utils";

import type { CardType } from "../../common/types";
import useAsyncJobs from "../../common/useAsyncJobs";
import { SET_CARDS_TO_ASYNC_JOB } from "../../services/graphql/mutations";
import { ASYNC_JOB } from "../../utils/asyncJobs";
import { CARD_TYPE } from "../../utils/constants";
import { CardLimitInput } from "../CardIssue/components/CardLimitInput";
import { VALIDATION_ERRORS } from "../CardIssue/utils";
import { getCardTypeText } from "../CardPreviewV2/utils";
import { showErrorToast, showSuccessToast } from "../Toast";

const UPDATE_CARD_LIMIT = gql`
  mutation updateCardLimit($id: ID!, $limit: Int!) {
    updateCardLimit(id: $id, limit: $limit) {
      ID
      limit
    }
  }
`;

type Props = {
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  open: boolean;
  selectedCards: CardType | CardType[];
};

const validateLimit = (value?: number) => {
  let errorMessage: string | undefined;
  const decimalGreaterThanZero = /^\d+\.\d*[1-9]+\d*$/.test(`${value}`);
  if (!value || value <= 0) {
    errorMessage = VALIDATION_ERRORS.EMPTY_AMOUNT;
  }
  if (decimalGreaterThanZero) {
    errorMessage = VALIDATION_ERRORS.INCORRECT_AMOUNT;
  }
  if (value && value > 9999999) {
    errorMessage = VALIDATION_ERRORS.BIG_AMOUNT;
  }
  return errorMessage;
};

export const AdjustLimitSidebar = ({ open, onClose, onConfirm, selectedCards }: Props) => {
  const cardsArray = useMemo(
    () => (Array.isArray(selectedCards) ? selectedCards : [selectedCards]),
    [selectedCards],
  );
  const isSingleCard = useMemo(() => cardsArray.length === 1, [cardsArray]);
  const singleCard = useMemo(
    () => (isSingleCard ? cardsArray[0] : null),
    [isSingleCard, cardsArray],
  );

  const {
    cardFormat,
    cardBehavior,
    last4,
    cardholder: { firstName = "", lastName = "" } = {},
  } = singleCard ?? {};
  const isVirtual = cardFormat === CARD_TYPE.VIRTUAL;
  const userName = singleCard && `${firstName} ${lastName}`;
  const cardTypeText = singleCard && getCardTypeText(isVirtual, cardBehavior);

  const [limit, setLimit] = useState<number | undefined>(convertToDollars(singleCard?.limit ?? 0));
  const [isFocused, setIsFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();

  const [updateCardLimit, { loading }] = useMutation(UPDATE_CARD_LIMIT, {
    awaitRefetchQueries: false,
  });
  const [setCardsAsyncJobs] = useMutation(SET_CARDS_TO_ASYNC_JOB);

  const [, upsertAsyncJob] = useAsyncJobs();

  const handleSubmit = useCallback(async () => {
    const validationError = validateLimit(limit);
    if (!limit || validationError) {
      setErrorMessage(validationError);
      return;
    }
    try {
      setIsLoading(true);
      if (cardsArray.length > 1) {
        await setCardsAsyncJobs({
          variables: { cardsAsyncJobsData: cardsArray, activeJob: true },
        });
        await upsertAsyncJob({
          jobType: ASYNC_JOB.CardsLimitChange,
          variables: {
            input: {
              operationType: "cardsLimitChange",
              operations: cardsArray.map(({ ID }) =>
                JSON.stringify({ ID, limit: convertToPennies(limit) }),
              ),
            },
          },
        });
      } else {
        await updateCardLimit({
          variables: { id: singleCard!.ID, limit: convertToPennies(limit) },
        });
        await onConfirm();
        showSuccessToast("Card limit changed", "primary-500");
      }
    } catch (error) {
      window.console.error(error);
      showErrorToast("Something went wrong. Please try again later");
    } finally {
      setIsLoading(false);
      onClose();
    }
  }, [cardsArray, limit, onClose, onConfirm, updateCardLimit]);

  return (
    <Sidebar
      title="Adjust card limit"
      open={open}
      onClose={onClose}
      actionButtons={[
        <Button
          key="cancel"
          text="Cancel"
          variant="secondary"
          size="large"
          disabled={loading || isLoading}
          onClick={onClose}
        />,
        <Button
          key="submit"
          text="Confirm"
          variant="primary"
          size="large"
          isLoading={loading || isLoading}
          onClick={handleSubmit}
        />,
      ]}
    >
      <>
        {isSingleCard && (
          <div className="mb-4 mt-0 flex items-center gap-2">
            <Icon size="small" name="CreditCard" color="text-500" />
            <div className="flex items-center justify-center gap-1">
              <Text variant="medium" weight="bold">
                {userName}
              </Text>
              <Text variant="medium">
                {cardTypeText} {last4 && `(...${last4})`}
              </Text>
            </div>
          </div>
        )}
        <div className="flex flex-col items-start gap-[1.125rem] self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-6 py-[1.125rem]">
          <div className="flex flex-col items-start gap-1 self-stretch">
            <div className="flex flex-col items-start">
              <Text color="text-500" className="text-sm/5" weight="bold">
                Card limit*
              </Text>
              <CardLimitInput
                $isFocused={isFocused}
                $isError={Boolean(errorMessage)}
                placeholder="Add amount"
                className="rounded-[0.25rem] border border-solid border-neutrals-200 bg-neutrals-50 placeholder:!text-[color:var(--cen-colors-placeholder-500)] focus:border-text-500"
                type="number"
                addonAfter="$"
                value={limit}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const { value } = e.target;

                  if (errorMessage) {
                    setErrorMessage(undefined);
                  }
                  if (value && !Number.isNaN(Number(value))) {
                    setLimit(Number(value));
                  } else {
                    setLimit(undefined);
                  }
                }}
                onFocus={() => {
                  setIsFocused(true);
                }}
                onBlur={() => {
                  setIsFocused(false);
                }}
              />
            </div>
            {errorMessage && (
              <Text variant="subtext" color="danger-600">
                {errorMessage}
              </Text>
            )}
            <Text variant="subtext" color="text-400">
              Remember to factor in tax, incidentals and emergency funds.
            </Text>
          </div>
        </div>
      </>
    </Sidebar>
  );
};
