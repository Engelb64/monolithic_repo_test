import type { Document } from "mongodb";

import { SortOrderMongo, SortOrderType } from "../Types";
import { MongoRepository, PRIMARY_SORT_FIELD_NAME } from "./MongoRepository";

export type PrimarySortFieldInfo = {
  addSortFieldStage: Document[];
  primarySortFieldName: string;
};

enum SortRank {
  Highest = 0,
  High,
  Medium,
  Low,
  Lowest,
}

export default class MongoSortHelper {
  public static generateSortScript({
    sortProperty,
    primaryDirection,
    isReversed,
  }: {
    isReversed: boolean;
    primaryDirection: SortOrderMongo;
    sortProperty?: string;
  }): PrimarySortFieldInfo {
    const docProperty = MongoRepository.getSortProp(sortProperty);

    // primaryDirection is already reversed when isReversed === true, but we need to get the original non-reversed direction
    // so that ranks for the values could be matched against offset's rank which was created using original direction
    let direction: SortOrderMongo;
    if (isReversed) {
      direction =
        primaryDirection === SortOrderMongo.ASC ? SortOrderMongo.DESC : SortOrderMongo.ASC;
    } else {
      direction = primaryDirection;
    }

    switch (docProperty) {
      case "expenseType.name":
        return {
          primarySortFieldName: "expenseTypeRank",
          addSortFieldStage: [],
        };
      case "costCenter.name":
        return {
          primarySortFieldName: "costCenterRank",
          addSortFieldStage: [],
        };
      case "purpose":
      case "notes":
        return MongoSortHelper.generateGenericSplitFieldScript(direction, docProperty);
      case "isPersonal":
        return MongoSortHelper.generateIsPersonalScript(direction);
      case "attendees":
        return MongoSortHelper.generateAttendeesScript(direction);
      default: {
        return docProperty.startsWith("customFields.")
          ? MongoSortHelper.generateCustomFieldScript(primaryDirection, docProperty)
          : {
              primarySortFieldName: docProperty,
              addSortFieldStage: [],
            };
      }
    }
  }

  private static generateAttendeesScript(direction: SortOrderMongo): PrimarySortFieldInfo {
    return {
      primarySortFieldName: PRIMARY_SORT_FIELD_NAME,
      addSortFieldStage: MongoSortHelper.generateSplitStringFieldTransformation(direction, {
        $cond: {
          if: { $isArray: "$$this.attendees" },
          then: {
            $reduce: {
              input: "$$this.attendees",
              initialValue: "",
              in: {
                $concat: ["$$value", ",", "$$this.fullName"],
              },
            },
          },
          else: "$$REMOVE",
        },
      }),
    };
  }

  private static generateIsPersonalScript(direction: SortOrderMongo): PrimarySortFieldInfo {
    return {
      primarySortFieldName: PRIMARY_SORT_FIELD_NAME,
      addSortFieldStage: [
        {
          $cond: {
            if: {
              $reduce: {
                input: "$splits.isPersonal",
                initialValue: true,
                in: {
                  $and: ["$$value", { $eq: [{ $first: "$splits.isPersonal" }, "$$this"] }],
                },
              },
            },
            then: {
              $cond: {
                if: { $first: "$splits.isPersonal" },
                then: { rank: SortRank.Low },
                else: { rank: SortRank.High },
              },
            },
            else: {
              rank: direction === SortOrderMongo.ASC ? SortRank.Lowest : SortRank.Highest,
            },
          },
        },
      ],
    };
  }

  private static generateGenericSplitFieldScript(
    direction: SortOrderMongo,
    docProperty: string,
  ): PrimarySortFieldInfo {
    return {
      primarySortFieldName: PRIMARY_SORT_FIELD_NAME,
      addSortFieldStage: MongoSortHelper.generateSplitStringFieldTransformation(
        direction,
        `$splits.${docProperty}`,
      ),
    };
  }

  private static generateCustomFieldScript(
    direction: SortOrderMongo,
    property: string,
  ): PrimarySortFieldInfo {
    return {
      primarySortFieldName: PRIMARY_SORT_FIELD_NAME,
      addSortFieldStage: MongoSortHelper.generateSplitStringFieldTransformation(direction, {
        $cond: {
          if: {
            $isArray: "$$this.customFields",
          },
          then: {
            $first: {
              $map: {
                as: "customField",
                in: "$$customField.value",
                input: {
                  $filter: {
                    cond: {
                      $eq: [
                        {
                          $concat: ["customFields.", "$$this.property"],
                        },
                        property,
                      ],
                    },
                    input: "$$this.customFields",
                  },
                },
              },
            },
          },
          else: "$$REMOVE",
        },
      }),
    };
  }

  private static generateSplitStringFieldTransformation(
    direction: SortOrderMongo,
    input: string | Document,
  ): Document[] {
    const highPriority = {
      rank: direction === SortOrderMongo.ASC ? SortRank.High : SortRank.Low,
      value: {
        $toUpper: { $trim: { input: { $first: `$${PRIMARY_SORT_FIELD_NAME}` } } },
      },
    };

    const mediumPriority = {
      rank: SortRank.Medium,
    };

    const lowPriority = {
      rank: direction === SortOrderMongo.ASC ? SortRank.Low : SortRank.High,
    };

    return [
      typeof input === "string"
        ? (input as unknown as Document)
        : {
            $map: {
              input: "$splits",
              in: input,
            },
          },
      {
        $cond: {
          if: {
            $reduce: {
              input: `$${PRIMARY_SORT_FIELD_NAME}`,
              initialValue: true,
              in: {
                $and: ["$$value", { $eq: [{ $first: `$${PRIMARY_SORT_FIELD_NAME}` }, "$$this"] }],
              },
            },
          },
          then: {
            $cond: {
              if: {
                $in: [{ $trim: { input: { $first: `$${PRIMARY_SORT_FIELD_NAME}` } } }, [null, ""]],
              },
              then: lowPriority,
              else: highPriority,
            },
          },
          else: mediumPriority,
        },
      },
    ];
  }

  public static generatePrimaryOffset(splitValues: string[], direction: SortOrderType) {
    // multiple values
    if (splitValues.length > 1) {
      return {
        rank: SortRank.Medium,
      };
    }

    // unassigned
    if (!splitValues.filter(Boolean).length) {
      return {
        rank: direction === SortOrderType.ASC ? SortRank.Low : SortRank.High,
      };
    }

    // single value
    return {
      rank: direction === SortOrderType.ASC ? SortRank.High : SortRank.Low,
      // @ts-expect-error TS2532
      value: splitValues[0].toUpperCase().trim(),
    };
  }

  public static getRankValue(hasValue: boolean, hasMultipleValues: boolean) {
    if (hasMultipleValues) return SortRank.Medium;
    return hasValue ? SortRank.High : SortRank.Low;
  }
}
