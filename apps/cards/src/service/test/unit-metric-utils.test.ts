import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ScheduledCardEventType,
  ScheduledEventStatus,
  type ICardEntry,
  type ScheduledCardEvent,
} from "@core/cards-sdk";

import {
  CardScheduleAction,
  sendCardScheduleMetricsEvent,
  sendScheduleHandlerMetricsEvent,
} from "../metricsUtils";

describe("MetricUtils", () => {
  const mockUserId = "mock-user-id";
  const mockCardId = "mock-card-id";

  const mockContext = {
    user: { ID: mockUserId, roles: [] },
    params: { metricEvents: { cardEdited: vi.fn() } },
    logger: {
      info: vi.fn(),
    },
  } as any;

  const sharedCardEditedAttributes = {
    "card id": mockCardId,
    "card format": "physical",
    "cardholder type": "employee",
    "card limit change method": "temporary",
    "card reset frequency": "monthly",
  };

  let cardEditedEventSpy;
  beforeEach(() => {
    cardEditedEventSpy = vi.spyOn(mockContext.params?.metricEvents, "cardEdited");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
  describe("sendCardScheduleMetricEvent", () => {
    it("should send a card edited metric event for limit schedule creation", () => {
      sendCardScheduleMetricsEvent(mockContext, {
        action: CardScheduleAction.create,
        card: { ID: "mock-card-id" } as ICardEntry,
        event: {
          type: ScheduledCardEventType.LimitChange,
          limit: 100,
          originalLimit: 50,
        } as any as ScheduledCardEvent,
      });

      expect(cardEditedEventSpy).toHaveBeenCalledWith(mockUserId, {
        ...sharedCardEditedAttributes,
        "card edited action taken": ["temp card limit scheduled"],
        "new card limit": 100,
        "temp card limit change amount": 50,
      });
    });

    it("should send a card edited metric event for inactive limit schedule updates", () => {
      sendCardScheduleMetricsEvent(mockContext, {
        action: CardScheduleAction.update,
        card: { ID: "mock-card-id" } as ICardEntry,
        event: {
          status: ScheduledEventStatus.Pending,
          type: ScheduledCardEventType.LimitChange,
          limit: 100,
          originalLimit: 50,
        } as any as ScheduledCardEvent,
      });

      expect(cardEditedEventSpy).toHaveBeenCalledWith(mockUserId, {
        ...sharedCardEditedAttributes,
        "card edited action taken": ["unapplied temp card limit edited"],
        "new card limit": 100,
        "temp card limit change amount": 50,
      });
    });

    it("should send a card edited metric event for active limit schedule updates", () => {
      sendCardScheduleMetricsEvent(mockContext, {
        action: CardScheduleAction.update,
        card: { ID: "mock-card-id" } as ICardEntry,
        event: {
          status: ScheduledEventStatus.Active,
          type: ScheduledCardEventType.LimitChange,
          limit: 100,
          originalLimit: 50,
        } as any as ScheduledCardEvent,
      });

      expect(cardEditedEventSpy).toHaveBeenCalledWith(mockUserId, {
        ...sharedCardEditedAttributes,
        "card edited action taken": ["applied temp card limit edited"],
        "new card limit": 100,
        "card limit change amount": 50,
      });
    });

    it("should send a card schedule metric event for inactive limit schedule deletes", () => {
      sendCardScheduleMetricsEvent(mockContext, {
        action: CardScheduleAction.delete,
        card: { ID: "mock-card-id" } as ICardEntry,
        event: {
          status: ScheduledEventStatus.Pending,
          type: ScheduledCardEventType.LimitChange,
          limit: 100,
          originalLimit: 50,
        } as any as ScheduledCardEvent,
      });

      expect(cardEditedEventSpy).toHaveBeenCalledWith(mockUserId, {
        ...sharedCardEditedAttributes,
        "card edited action taken": ["unapplied temp card limit deleted"],
        "new card limit": 50,
        "temp card limit change amount": -50,
      });
    });

    it("should send a card schedule metric event for active limit schedule deletes", () => {
      sendCardScheduleMetricsEvent(mockContext, {
        action: CardScheduleAction.delete,
        card: { ID: "mock-card-id" } as ICardEntry,
        event: {
          status: ScheduledEventStatus.Active,
          type: ScheduledCardEventType.LimitChange,
          limit: 100,
          originalLimit: 50,
        } as any as ScheduledCardEvent,
      });

      expect(cardEditedEventSpy).toHaveBeenCalledWith(mockUserId, {
        ...sharedCardEditedAttributes,
        "card edited action taken": ["applied temp card limit deleted"],
        "new card limit": 50,
        "card limit change amount": -50,
      });
    });
  });

  describe("sendCardScheduleHandlerMetricEvent", () => {
    it("should send a card edited metric event for limit schedule activation", () => {
      sendScheduleHandlerMetricsEvent(mockContext, {
        card: { ID: "mock-card-id" } as ICardEntry,
        event: {
          type: ScheduledCardEventType.LimitChange,
          limit: 100,
          originalLimit: 50,
        } as any as ScheduledCardEvent,
        isEndEvent: false,
      });
      expect(cardEditedEventSpy).toHaveBeenCalledWith(mockUserId, {
        ...sharedCardEditedAttributes,
        "card edited action taken": ["temp card limit applied"],
        "card limit change amount": 50,
        "new card limit": 100,
      });
    });

    it("should send a card edited metric event for limit schedule expiry", () => {
      sendScheduleHandlerMetricsEvent(mockContext, {
        card: { ID: "mock-card-id" } as ICardEntry,
        event: {
          type: ScheduledCardEventType.LimitChange,
          limit: 100,
          originalLimit: 50,
        } as any as ScheduledCardEvent,
        isEndEvent: true,
      });
      expect(cardEditedEventSpy).toHaveBeenCalledWith(mockUserId, {
        ...sharedCardEditedAttributes,
        "card edited action taken": ["temp card limit expired"],
        "card limit change amount": -50,
        "new card limit": 50,
      });
    });
  });
});
