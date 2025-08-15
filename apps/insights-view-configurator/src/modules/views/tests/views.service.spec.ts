import { Test, TestingModule } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { ViewFilterDto } from "../dto/view-filter.dto";
import { ViewDto } from "../dto/view.dto";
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
const ctx: ContextDto = { user: { ID: "mockedUserID", orgID: "mockedOrgID" } } as ContextDto;
const viewID = "123";

vi.mock("@core/common", async () => ({
  ...(await vi.importActual("@core/common")),
  Utils: {
    newID: () => viewID,
  },
}));

describe("ViewsService", () => {
  let service: ViewsService;
  let viewsRepository: ViewsRepository;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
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

    service = module.get<ViewsService>(ViewsService);
    viewsRepository = module.get<ViewsRepository>(ViewsRepository);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });

  it("should get default view", () => {
    const result = service["getDefaultView"]();

    expect(result.ID).toEqual("DEFAULT");
    expect(result.name).toEqual("Default view");
    expect(result.endDate).to.exist;
    expect(result.startDate).to.exist;
    expect(result.filters).toHaveLength(0);
  });

  it("should get all views", async () => {
    const PK = `ORGID#${ctx.user.orgID}`;
    const skPrefix = `INSIGHTS_VIEW#USERID#${ctx.user.ID}`;
    const options = {
      beginsWith: skPrefix,
    };

    const viewDocument = {
      PK,
      SK: `${skPrefix}ID#${viewID}`,
      entityType: "INSIGHTS_VIEW",
      startDate: new Date().toISOString(),
      endDate: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      modifiedAt: new Date().toISOString(),
      filters: [],
      name: "Test filter",
    };

    const queryResult: any = {
      Items: [viewDocument],
    };

    const req = vi.spyOn(viewsRepository.table, "query").mockResolvedValue(queryResult);

    const result = await service.getViews(ctx);

    expect(req).toBeCalledWith(PK, options);

    expect(result).toHaveLength(2);

    const defaultView = result.find((view) => view.ID === "DEFAULT");
    expect(defaultView).to.exist;

    const userView = result.find((view) => view.ID === viewID);
    expect(userView).to.exist;
    expect(userView?.ID).toEqual(viewID);
    expect(userView?.name).toEqual(viewDocument.name);
    expect(userView?.startDate).toEqual(viewDocument.startDate);
    expect(userView?.endDate).toEqual(viewDocument.endDate);
    expect(userView?.filters.length).toEqual(viewDocument.filters.length);
  });

  it("should create view", async () => {
    const viewDto = new ViewDto();
    const filterDto = new ViewFilterDto();
    filterDto.property = "amount";
    filterDto.values = [100];

    viewDto.name = "Test view";
    viewDto.startDate = new Date().toISOString();
    viewDto.endDate = new Date().toISOString();
    viewDto.filters = [filterDto];

    const createViewParams = {
      PK: `ORGID#${ctx.user.orgID}`,
      SK: `INSIGHTS_VIEW#USERID#${ctx.user.ID}ID#${viewID}`,
      name: viewDto.name,
      startDate: viewDto.startDate,
      endDate: viewDto.endDate,
      filters: viewDto.filters,
    };

    const req = vi.spyOn(viewsRepository.entity, "put");

    await service.addView(ctx, viewDto);

    expect(req).toBeCalledWith(createViewParams);
  });

  it("should update view", async () => {
    const viewDto = new ViewDto();
    const filterDto = new ViewFilterDto();
    filterDto.property = "amount";
    filterDto.ID = "123";
    filterDto.name = "Amount";
    filterDto.values = [100];

    viewDto.name = "Test view";
    viewDto.startDate = new Date().toISOString();
    viewDto.endDate = new Date().toISOString();
    viewDto.filters = [filterDto];
    const createViewParams = {
      PK: `ORGID#${ctx.user.orgID}`,
      SK: `INSIGHTS_VIEW#USERID#${ctx.user.ID}ID#${viewID}`,
      name: viewDto.name,
      startDate: viewDto.startDate,
      endDate: viewDto.endDate,
      filters: viewDto.filters,
    };

    const req = vi.spyOn(viewsRepository.entity, "update");

    await service.updateView(ctx, viewID, viewDto);

    expect(req).toBeCalledWith(createViewParams);
  });

  it("should delete view", async () => {
    const req = vi.spyOn(viewsRepository.entity, "delete");

    await service.deleteView(ctx, viewID);

    const deleteParams = {
      PK: `ORGID#${ctx.user.orgID}`,
      SK: `INSIGHTS_VIEW#USERID#${ctx.user.ID}ID#${viewID}`,
    };
    expect(req).toBeCalledWith(deleteParams);
  });
});
