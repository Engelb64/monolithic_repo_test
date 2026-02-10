import _ from "lodash";

import type { IContext } from "@core/common";

import type { IReadyToSubmit } from "../Forms";
import type { IEvaluatedFormField, IExpense } from "../Types";
import { flippedMileageDistanceProperties } from "../utils";

type NotReadyToSubmitReasons = string[];
type FieldProcessor = (
  ctx: IContext,
  expense: IExpense,
  field: IEvaluatedFormField,
  value: unknown,
) => NotReadyToSubmitReasons;

export default class ReadyToSubmitHelper {
  public static isExpenseReadyToSubmit(
    ctx: IContext,
    expense: IExpense,
    evaluatedFields: IEvaluatedFormField[],
  ): IReadyToSubmit {
    // @ts-expect-error TS2741
    return evaluatedFields.reduce(
      // @ts-expect-error TS2769
      (prev, field) => {
        const value = ReadyToSubmitHelper.getFieldValue(expense, field.property);
        const processor = ReadyToSubmitHelper.getFieldProcessor(field.property);
        const notReadyToSubmitReasons = processor(ctx, expense, field, value);

        return {
          isExpenseReadyToSubmit:
            prev.isExpenseReadyToSubmit && notReadyToSubmitReasons.length === 0,
          notReadyToSubmitReasons: [...prev.notReadyToSubmitReasons, ...notReadyToSubmitReasons],
        };
      },
      {
        isExpenseReadyToSubmit: true,
        notReadyToSubmitReasons: [],
      },
    );
  }

  private static getFieldValue(expense: IExpense, fieldProperty: string): unknown {
    if (fieldProperty.includes("distance")) {
      return _.get(
        expense,
        fieldProperty,
        _.get(expense, flippedMileageDistanceProperties[fieldProperty]),
      );
    }

    return _.get(expense, fieldProperty);
  }

  private static getFieldProcessor(fieldProperty: string): FieldProcessor {
    switch (fieldProperty) {
      case "amount":
      case "fields.forex.originatingCurrency.amountRaw":
        return ReadyToSubmitHelper.combine(
          ReadyToSubmitHelper.amountFieldProcessor.bind(this),
          ReadyToSubmitHelper.defaultFieldProcessor.bind(this),
        );
      case "fields.mileage.route":
        return ReadyToSubmitHelper.routeFieldProcessor.bind(this);
      case "fields.travel.booking.type":
        return ReadyToSubmitHelper.combine(
          ReadyToSubmitHelper.bookingTypeFieldProcessor.bind(this),
          ReadyToSubmitHelper.defaultFieldProcessor.bind(this),
        );
      case "attendees":
        return ReadyToSubmitHelper.combine(
          ReadyToSubmitHelper.attendeesFieldProcessor.bind(this),
          ReadyToSubmitHelper.defaultFieldProcessor.bind(this),
        );
      default:
        return ReadyToSubmitHelper.defaultFieldProcessor.bind(this);
    }
  }

  // eslint-disable-next-line max-params
  private static defaultFieldProcessor(
    ctx: IContext,
    __: IExpense,
    field: IEvaluatedFormField,
    value: unknown,
  ): NotReadyToSubmitReasons {
    if (field.isRequired) {
      if (!_.isNil(value) && value !== "") {
        ctx.logger.verbose(`${field.property} is required and has been provided.`, { value });

        return [];
      } else {
        ctx.logger.verbose(`${field.property} is required but has NOT been provided.`);

        return [`${field.property} is required but has NOT been provided.`];
      }
    } else {
      if (value) ctx.logger.verbose(`${field.property} is optional but has been provided.`);
      else ctx.logger.verbose(`${field.property} is optional and has NOT been provided.`);

      return [];
    }
  }

  // eslint-disable-next-line max-params
  private static amountFieldProcessor(
    __: IContext,
    expense: IExpense,
    field: IEvaluatedFormField,
    value: unknown,
  ): NotReadyToSubmitReasons {
    if (expense.isASplit && field.isRequired && field.isVisible && value === 0) {
      return ["Split cannot have 0 amount"];
    }

    // FIR-909: Mileage expenses must not be submitted before the calculation step has completed.
    // If amount is still 0, the distance/amount calculation may not have run yet (e.g. async map).
    if (expense.isMileage && (value === 0 || value === undefined)) {
      return [
        "Mileage calculation has not completed. Please wait for the distance and amount to be calculated before submitting.",
      ];
    }

    return [];
  }

  // eslint-disable-next-line max-params
  private static bookingTypeFieldProcessor(
    __: IContext,
    expense: IExpense,
    field: IEvaluatedFormField,
    value: unknown,
  ): NotReadyToSubmitReasons {
    if (field?.isRequired && value === "none") {
      return [`${field.property} is required but has NOT been provided.`];
    }

    return [];
  }

  // eslint-disable-next-line max-params
  private static attendeesFieldProcessor(
    __: IContext,
    ___: IExpense,
    field: IEvaluatedFormField,
    value: unknown,
  ): NotReadyToSubmitReasons {
    if (field?.isRequired && Array.isArray(value) && value.length === 0) {
      return [`${field.property} is required but has NOT been provided.`];
    }

    return [];
  }

  // eslint-disable-next-line max-params
  private static routeFieldProcessor(
    __: IContext,
    ___: IExpense,
    field: IEvaluatedFormField,
    value: unknown,
  ): NotReadyToSubmitReasons {
    if (!field.isVisible) {
      return [];
    }

    if (!_.isArray(value) || value.length < 2) {
      return [`${field.property} must have at least 2 stops`];
    }

    return value.flatMap((stop, idx) =>
      _.isEmpty(stop.location) ? [`${field.property}[${idx}] has empty location data`] : [],
    );
  }

  private static combine(...processors: FieldProcessor[]): FieldProcessor {
    // eslint-disable-next-line max-params
    return (ctx, expense, field, value) =>
      processors.reduce(
        (prev, processor) => [...prev, ...processor(ctx, expense, field, value)],
        [] as NotReadyToSubmitReasons,
      );
  }
}
