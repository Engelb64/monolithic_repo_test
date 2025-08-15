import { useCallback, useEffect, useRef, useState } from "react";
import dayjs from "dayjs";
import { get, isNil, some } from "lodash";
import { useLazyQuery } from "react-apollo";

import { Divider, Notifier } from "@core/ui-legacy";

import API from "../services/rest/api";
import { isNameValid } from "../utils";

export const useDynamicForm = ({ context, entityQuery, variables }) => {
  const [getForm, { data: fieldsData, loading: entityLoading, error: entityError, refetch }] =
    useLazyQuery(entityQuery, {
      fetchPolicy: "network-only",
      nextFetchPolicy: "cache-and-network",
    });

  const [hasErrors, setHasErrors] = useState(false);
  const allUsersRef = useRef([]);
  const userRef = useRef({});
  useEffect(() => {
    allUsersRef.current = get(context, "users.items", []);
    userRef.current = get(context, "user", {});
  }, [context]);

  const rulesMapRef = useRef({
    validateUserName: (_, value, callback) => {
      if (!value) {
        callback("Enter this field for new user.");
        return;
      }
      if (isNameValid(value)) {
        callback("Please do not use numbers or special characters.");
        return;
      }
      callback();
    },
    validateEmailAddressInput: (_, value, callback) => {
      if (!value) {
        callback("Enter a valid email address.");
        return;
      }
      const emailIsInUse = some(
        allUsersRef.current,
        (user) => user.emailAddress.toLowerCase() === value.toLowerCase(),
      );
      if (emailIsInUse) {
        setHasErrors(true);
        callback("A user with this email address already exists.");
        return;
      }
      setHasErrors(false);
      callback();
    },
    validateEmailAddressInputOnEdit: (_, value, callback) => {
      const emailIsInUse =
        some(
          allUsersRef.current,
          (usr) => usr.emailAddress.toLowerCase() === value.toLowerCase(),
        ) && value !== userRef.current.emailAddress;
      if (emailIsInUse) {
        setHasErrors(true);
        callback("A user with this email address already exists.");
        return;
      }
      setHasErrors(false);
      callback();
    },
    validateCardLimitInput: (_, value, callback) => {
      if (!value || value < 1 || value > 9999999 || value % 1 !== 0) {
        callback("Card limit cannot exceed $9,999,999, be less than $1, or contain decimals");
        return;
      }
      callback();
    },
    validateDateRangeInput: (_, value, callback) => {
      if (!value?.from || !value?.to) {
        callback("Please select a date range.");
        return;
      }
      if (dayjs(value.from).isSame(dayjs(value.to), "day")) {
        callback("The start and end dates cannot be the same.");
        return;
      }
      callback();
    },
    validateScheduleEndDateInput: (form) => (rule, value, callback) => {
      const startDate = form.getFieldValue(rule.startDatePropName);
      if (startDate && value) {
        const isSame = dayjs(startDate).isSame(dayjs(value), "day");
        const isBefore = dayjs(value).isBefore(dayjs(startDate), "day");
        if (isSame || isBefore) {
          callback("The end date cannot be the same as or earlier than the start date.");
          return;
        }
      }
      callback();
    },
  });

  const actionsMapRef = useRef({
    handleSendWelcomeEmail: () => {
      const ID = get(userRef.current, "ID");
      const fullName = get(userRef.current, "fullName");
      API.sendWelcomeEmail(ID)
        .then(() =>
          Notifier.notification({
            type: "success",
            message: `Send welcome email`,
            description: `${fullName} has been sent a welcome email`,
          }),
        )
        .catch(() => {
          Notifier.notification({
            type: "error",
            message: "Send welcome email",
            description: "Oops. There was a problem sending the welcome email. Please try again.",
          });
        });
    },
  });

  const dividersMapRef = useRef({
    userInfoPageDivider: Divider,
  });

  const filedRulesNormalizer = useCallback((rules, isRequired, form) => {
    if (rules?.length) {
      return rules.map((rule) => {
        const res = { ...rule };
        if (!isNil(get(rule, "required"))) {
          res.required = isRequired;
        }
        if (!isNil(get(rule, "validator"))) {
          if (rule.validator === "validateScheduleEndDateInput" && form) {
            const validatorWithForm = rulesMapRef.current[rule.validator]?.(form);
            res.validator = validatorWithForm;
          } else {
            res.validator = rulesMapRef.current[rule.validator];
          }
        }
        return res;
      });
    }
    if (typeof isRequired === "boolean") {
      return [{ required: isRequired }];
    }
    return [];
  }, []);

  useEffect(
    () => {
      if (context && !fieldsData) {
        getForm({
          variables,
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [context, fieldsData],
  );

  return {
    fieldsData,
    entityLoading,
    entityError,
    getForm,
    refetch,
    rulesMap: rulesMapRef.current,
    actionsMap: actionsMapRef.current,
    dividersMap: dividersMapRef.current,
    filedRulesNormalizer,
    hasErrors,
  };
};
