import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger, LambdaService } from "@core/nestjs-shared";

import { ScheduledEventsRepository } from "../event-scheduler.repository";
import { EventSchedulerService } from "../event-scheduler.service";

describe("EventSchedulerService", () => {
  let eventSchedulerService: EventSchedulerService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        {
          provide: AppLogger,
          useValue: {
            serviceName: "event-scheduler",
          },
        },
        EventSchedulerService,
        {
          provide: ConfigService,
          useValue: {
            get: () => "some-data",
          },
        },
        {
          provide: ScheduledEventsRepository,
          useValue: {
            create: () => Promise.resolve(),
          },
        },
        {
          provide: LambdaService,
          useValue: {
            invokeLambda: () => Promise.resolve(),
          },
        },
      ],
    }).compile();
    eventSchedulerService = moduleRef.get<EventSchedulerService>(EventSchedulerService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(eventSchedulerService).toBeDefined();
  });
});
