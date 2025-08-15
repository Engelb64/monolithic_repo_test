import { Test, TestingModule } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger } from "@core/nestjs-shared";

import { ViewsController } from "../views.controller";
import { ViewsRepository } from "../views.repository";
import { ViewsService } from "../views.service";

const viewsRepositoryMock = {
  table: {
    query: vi.fn(),
  },
  entity: {
    put: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
};

describe("ViewsController", () => {
  let controller: ViewsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ViewsController],
      providers: [
        ViewsService,
        {
          provide: AppLogger,
          useValue: {
            serviceName: "insightsviewconfigurator",
          },
        },
        {
          provide: ViewsRepository,
          useValue: viewsRepositoryMock,
        },
      ],
    }).compile();

    controller = module.get<ViewsController>(ViewsController);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(controller).toBeDefined();
  });
});
