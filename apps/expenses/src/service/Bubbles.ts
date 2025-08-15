import _ from "lodash";

import type { IBubble, IBubbleItem, IFlag, IReimbursementDetails } from "@core/center-sdk";
import { Time } from "@core/common";

export enum Colors {
  midnight = "#001C3D",
  white = "#FFFFFF",
  center_yellow = "#FDB913",
  monumental = "#849099",
  danger_red = "#9B283C",
}

const bubbleGroups = {
  REIMBURSABLE_BUBBLE: {
    groupType: "outOfPocketGroup",
    title: "Reimbursable",
    items: [
      {
        text: "The expense is reimbursable.",
        flagType: "outOfPocketGroup",
      },
    ],
    bgColor: Colors.midnight,
    titleColor: Colors.white,
  },
  NON_REIMBURSABLE_BUBBLE: {
    groupType: "outOfPocketGroup",
    title: "Non-Reimbursable",
    items: [
      {
        text: "The expense is not reimbursable.",
        flagType: "reimbursementGroup",
      },
    ],
    bgColor: Colors.midnight,
    titleColor: Colors.white,
  },
  PERSONAL_BUBBLE: {
    groupType: "personalGroup",
    title: "Personal",
    items: [
      {
        text: "The expense has been marked as personal.",
        flagType: "personalGroup",
      },
    ],
    bgColor: Colors.center_yellow,
    titleColor: Colors.midnight,
  },
  SPLIT_BUBBLE: {
    groupType: "splitGroup",
    title: "Split",
    items: [
      {
        text: "The expense is split.",
        flagType: "splitGroup",
      },
    ],
    bgColor: Colors.midnight,
    titleColor: Colors.white,
  },
  UNPAID_BUBBLE: {
    groupType: "reimbursementGroup",
    title: "Unpaid",
    items: [
      {
        text: "Payment is pending approval.",
        flagType: "reimbursementGroup",
      },
    ],
    bgColor: Colors.monumental,
    titleColor: Colors.white,
  },
  DENIED_PAYMENT_BUBBLE: {
    groupType: "reimbursementGroup",
    title: "Denied Payment",
    items: [
      {
        text: "The expense will not be reimbursed.",
        flagType: "reimbursementGroup",
      },
    ],
    bgColor: Colors.monumental,
    titleColor: Colors.white,
  },
  PENDING_PAYMENT_BUBBLE: {
    groupType: "reimbursementGroup",
    title: "Pending Payment",
    items: [
      {
        text: "Payment is pending settlement.",
        flagType: "reimbursementGroup",
      },
    ],
    bgColor: Colors.monumental,
    titleColor: Colors.white,
  },
};
export class Bubbles {
  private static parseDateTime(date: string, timeZone?: string): string {
    // @ts-expect-error TS2322
    return date ? Time.parseDateTime(String(date), timeZone)?.toFormat("LLL dd, yyyy") : "unknown";
  }

  public static createBubble({
    groupType,
    items,
    title,
    bgColor = Colors.center_yellow,
    titleColor = Colors.midnight,
  }: {
    groupType: string;
    items: IBubbleItem[];
    title: string;
    bgColor?: string;
    titleColor?: string;
  }): IBubble {
    return {
      groupType,
      title,
      items,
      bgColor,
      titleColor,
    };
  }

  private static createBubbleItemFromFlag(flag: IFlag): IBubbleItem {
    return {
      text: flag.description,
      title: flag.title,
      flagID: flag.ID,
      flagType: flag.type,
    };
  }

  public static createBubblesFromFlags(
    flags: IFlag[],
    bgColor?: string,
    titleColor?: string,
  ): IBubble[] {
    const flagsGroups = _.groupBy(flags, "group.type");
    const bubbles: IBubble[] = [];
    for (const key in flagsGroups) {
      const flagGroup = flagsGroups[key]!;
      const flag = flagGroup[0]!;
      const items: IBubbleItem[] = flagGroup.map(this.createBubbleItemFromFlag.bind(this));
      bubbles.push(
        Bubbles.createBubble({
          groupType: flag.group.type,
          items,
          title: flag.group.name,
          bgColor,
          titleColor,
        }),
      );
    }
    return bubbles;
  }

  public static createOutOfPocketBubble(): IBubble {
    return bubbleGroups.REIMBURSABLE_BUBBLE;
  }

  public static createPersonalBubble(): IBubble {
    return bubbleGroups.PERSONAL_BUBBLE;
  }

  public static createSplitBubble(): IBubble {
    return bubbleGroups.SPLIT_BUBBLE;
  }

  public static createUnpaidBubble(): IBubble {
    return bubbleGroups.UNPAID_BUBBLE;
  }

  public static createPendingTransferBubble(
    scheduledPaymentDateTime: string,
    timeZone?: string,
  ): IBubble {
    const date = this.parseDateTime(scheduledPaymentDateTime, timeZone);
    return {
      groupType: "reimbursementGroup",
      title: "Pending Transfer",
      items: [
        {
          text: `Payment is pending ACH transfer on ${date}`,
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: Colors.monumental,
      titleColor: Colors.white,
    };
  }

  public static createPendingPaymentBubble(): IBubble {
    return bubbleGroups.PENDING_PAYMENT_BUBBLE;
  }

  public static createDeniedPaymentBubble(): IBubble {
    return bubbleGroups.DENIED_PAYMENT_BUBBLE;
  }

  public static createErrorPaymentBubble(errorMessage: string): IBubble {
    return {
      groupType: "reimbursementGroup",
      title: "Payment Error",
      items: [
        {
          text: errorMessage,
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: Colors.danger_red,
      titleColor: Colors.white,
    };
  }

  public static createPaidDirectBubble(paymentDateTime: string, timeZone?: string): IBubble {
    const date = this.parseDateTime(paymentDateTime, timeZone);

    return {
      groupType: "reimbursementGroup",
      title: "Paid - Direct",
      items: [
        {
          text: `Paid on ${date}.`,
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: Colors.monumental,
      titleColor: Colors.white,
    };
  }

  public static createPaidIndirectBubble(paymentDateTime: string, timeZone?: string): IBubble {
    const date = this.parseDateTime(paymentDateTime, timeZone);

    return {
      groupType: "reimbursementGroup",
      title: "Paid - Indirect",
      items: [
        {
          text: `Paid on ${date}.`,
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: Colors.monumental,
      titleColor: Colors.white,
    };
  }

  public static createNonReimbursableBubble(): IBubble {
    return bubbleGroups.NON_REIMBURSABLE_BUBBLE;
  }

  public static addBubbles({
    bubbles,
    reimbursement,
    approvedDateTime,
    timeZone,
  }: {
    approvedDateTime: string;
    bubbles: IBubble[];
    reimbursement: IReimbursementDetails;
    timeZone?: string;
  }) {
    switch (reimbursement?.status) {
      case "Payment Requested":
      case "Unpaid": {
        if (reimbursement.isOrgDirectPolicy) {
          reimbursement.scheduledPaymentDateTime
            ? bubbles.push(
                Bubbles.createPendingTransferBubble(
                  reimbursement.scheduledPaymentDateTime,
                  timeZone,
                ),
              )
            : bubbles.push(Bubbles.createUnpaidBubble());
        } else {
          if (approvedDateTime) {
            const indirectApprovedUnpaidBubble = _.cloneDeep(bubbleGroups.UNPAID_BUBBLE);
            // @ts-expect-error TS2532
            indirectApprovedUnpaidBubble.items[0].text = "Pending indirect reimbursement.";
            bubbles.push(indirectApprovedUnpaidBubble);
          } else {
            bubbles.push(Bubbles.createUnpaidBubble());
          }
        }
        break;
      }
      case "Pending Payment": {
        bubbles.push(Bubbles.createPendingPaymentBubble());
        break;
      }
      case "Paid - Direct": {
        // @ts-expect-error TS2345
        bubbles.push(Bubbles.createPaidDirectBubble(reimbursement.paymentDateTime, timeZone));
        break;
      }
      case "Payment Cancelled":
      case "Payment Error": {
        const errorMessage =
          reimbursement.errorMessage || "An error occurred processing this payment.";
        bubbles.push(Bubbles.createErrorPaymentBubble(errorMessage));
        break;
      }
      case "Paid - Indirect": {
        // @ts-expect-error TS2345
        bubbles.push(Bubbles.createPaidIndirectBubble(reimbursement.paymentDateTime, timeZone));
        break;
      }
      default:
        break;
    }
  }
}
