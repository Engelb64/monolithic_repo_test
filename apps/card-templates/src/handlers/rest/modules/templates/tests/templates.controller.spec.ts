import { HttpException, HttpStatus } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ICardTemplatesSchema } from "@core/card-templates-sdk";
import { CardBehavior } from "@core/cards-sdk";
import { AppLogger, ContextDto } from "@core/nestjs-shared";

import { PatchOperation, TemplateDto } from "../dto/templates.dto";
import { TemplatesController } from "../templates.controller";
import { TemplatesRepository } from "../templates.repository";
import { TemplatesService } from "../templates.service";

const templatesRepositoryMock = {
  table: {
    query: vi.fn(),
  },
  entity: {
    put: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
};

const mockTemplatesService = {
  addEntity: vi.fn(),
  getEntityById: vi.fn(),
  applyPatchOperation: vi.fn(),
  transformToDynamoDbSchema: vi.fn(),
  updateEntity: vi.fn(),
  validatePatchOperation: vi.fn(),
  validateNameUniqueness: vi.fn(),
  validateLimits: vi.fn(),
  validateUniqueMccsAndGroups: vi.fn(),
  unsetDefaultTemplate: vi.fn(),
};

describe("TemplatesController", () => {
  let controller: TemplatesController;
  let service: TemplatesService;

  const mockContext: ContextDto = {
    user: { orgID: "ORG#1234", roles: ["CR"] },
  } as ContextDto;

  const mockTemplate: TemplateDto = {
    ID: "TEMPLATE#1",
    orgID: "ORG#1234",
    name: "Test Template",
    description: "A test template",
    isDefault: false,
    cardBehavior: CardBehavior.standard,
    cadence: "monthly",
    cardLimit: 1000,
    dailyLimit: 100,
    transactionLimit: 50,
    rules: {
      enabled: true,
    },
    type: CardBehavior.standard,
    createdAt: "2023-12-25T00:00:00.000Z",
    modifiedAt: "2023-12-25T00:00:00.000Z",
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TemplatesController],
      providers: [
        {
          provide: AppLogger,
          useValue: {
            info: vi.fn(),
            error: vi.fn(),
            verbose: vi.fn(),
          },
        },
        {
          provide: TemplatesRepository,
          useValue: templatesRepositoryMock,
        },
        {
          provide: TemplatesService,
          useValue: mockTemplatesService,
        },
      ],
    }).compile();

    controller = module.get<TemplatesController>(TemplatesController);
    service = module.get<TemplatesService>(TemplatesService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should update the name field in patchCardTemplate", async () => {
    const patchOperations: PatchOperation[] = [
      {
        op: "replace",
        path: "name",
        value: "Updated Template Name",
      },
    ];

    const updatedTemplate = {
      ...mockTemplate,
      name: "Updated Template Name",
    };

    const dynamoDbEntity: ICardTemplatesSchema = {
      PK: "ORG#1234",
      SK: "ID#TEMPLATE#1",
      "GSI1-SK": "DEFAULT#FALSE#NAME#UPDATED TEMPLATE NAME#ID#TEMPLATE#1",
      "GSI2-SK": "NAME#UPDATED TEMPLATE NAME#ID#TEMPLATE#1",
      name: "Updated Template Name",
      description: mockTemplate.description,
      isDefault: mockTemplate.isDefault,
      type: mockTemplate.cardBehavior,
      areRulesEnabled: mockTemplate.rules?.enabled || true,
      createdAt: mockTemplate.createdAt,
      modifiedAt: expect.any(String),
    };

    vi.spyOn(service, "getEntityById").mockResolvedValue([mockTemplate]);
    vi.spyOn(service, "validatePatchOperation").mockReturnValue(true);
    vi.spyOn(service, "applyPatchOperation").mockImplementation((entity, operation) => {
      if (operation.op === "replace" && operation.path === "name") {
        entity.name = operation.value as string;
      }
    });
    vi.spyOn(service, "transformToDynamoDbSchema").mockReturnValue(dynamoDbEntity);
    vi.spyOn(service, "updateEntity").mockResolvedValue(undefined);
    vi.spyOn(service, "getEntityById").mockResolvedValueOnce([updatedTemplate]);

    await controller.patchCardTemplate(mockContext, "TEMPLATE#1", patchOperations);

    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(service.getEntityById).toHaveBeenCalledWith(mockContext, "TEMPLATE#1");
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(service.applyPatchOperation).toHaveBeenCalledWith(updatedTemplate, patchOperations[0]);
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(service.transformToDynamoDbSchema).toHaveBeenCalledWith(
      mockContext,
      "TEMPLATE#1",
      updatedTemplate,
    );
    // eslint-disable-next-line @typescript-eslint/unbound-method
    expect(service.updateEntity).toHaveBeenCalledWith(mockContext, "TEMPLATE#1", dynamoDbEntity);
  });
});

describe("TemplatesController - Validation Tests", () => {
  let controller: TemplatesController;
  let service: TemplatesService;

  const mockContext: ContextDto = {
    user: { orgID: "ORG#1234", roles: ["CR"] },
  } as ContextDto;

  const validTemplateWithRules: TemplateDto = {
    ID: "TEMPLATE#1",
    orgID: "ORG#1234",
    name: "Test Template",
    isDefault: false,
    cardBehavior: CardBehavior.standard,
    type: CardBehavior.standard,
    rules: {
      enabled: true,
      limit: [
        {
          controlType: "spendingLimit",
          mccs: ["1234", "5678"],
          mccGroups: [{ ID: "1", code: "Group1" }],
          dailyLimit: 500,
          transactionLimit: 100,
        },
      ],
    },
    createdAt: "2025-12-25T00:00:00.000Z",
    modifiedAt: "2025-12-25T00:00:00.000Z",
  };

  const invalidTemplateWithDuplicateMccs: TemplateDto = {
    ...validTemplateWithRules,
    rules: {
      ...validTemplateWithRules.rules,
      enabled: true,
      limit: [
        {
          controlType: "spendingLimit",
          mccs: ["1234", "5678"],
          mccGroups: [{ ID: "1", code: "Group1" }],
        },
        {
          controlType: "spendingLimit",
          mccs: ["1234"], // Duplicate MCC
          mccGroups: [{ ID: "2", code: "Group2" }],
        },
      ],
    },
  };

  const invalidTemplateWithDuplicateGroups: TemplateDto = {
    ...validTemplateWithRules,
    rules: {
      ...validTemplateWithRules.rules,
      enabled: true,
      limit: [
        {
          controlType: "spendingLimit",
          mccGroups: [{ ID: "1", code: "Group1" }],
        },
        {
          controlType: "spendingLimit",
          mccGroups: [{ ID: "1", code: "Group1" }], // Duplicate MCC Group
        },
      ],
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [TemplatesController],
      providers: [
        {
          provide: AppLogger,
          useValue: {
            info: vi.fn(),
            error: vi.fn(),
            verbose: vi.fn(),
          },
        },
        {
          provide: TemplatesRepository,
          useValue: templatesRepositoryMock,
        },
        {
          provide: TemplatesService,
          useValue: mockTemplatesService,
        },
      ],
    }).compile();

    controller = module.get<TemplatesController>(TemplatesController);
    service = module.get<TemplatesService>(TemplatesService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("createEntity validation", () => {
    it("should throw an error if MCCs are duplicated across rules", async () => {
      vi.spyOn(service, "validateNameUniqueness").mockResolvedValue();
      vi.spyOn(service, "addEntity").mockResolvedValue(validTemplateWithRules.ID);
      vi.spyOn(service, "validateUniqueMccsAndGroups").mockImplementation((limits) => {
        const mccSet = new Set<string>();
        for (const limit of limits) {
          if (limit.mccs) {
            for (const mcc of limit.mccs) {
              if (mccSet.has(mcc)) {
                throw new HttpException(
                  `Duplicate MCC "${mcc}" found across spending limit rules.`,
                  HttpStatus.BAD_REQUEST,
                );
              }
              mccSet.add(mcc);
            }
          }
        }
      });

      await expect(
        controller.createEntity(mockContext, invalidTemplateWithDuplicateMccs),
      ).rejects.toThrowError('Duplicate MCC "1234" found across spending limit rules.');

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.validateUniqueMccsAndGroups).toHaveBeenCalledWith(
        invalidTemplateWithDuplicateMccs?.rules?.limit,
      );
    });

    it("should throw an error if MCC Groups are duplicated across rules", async () => {
      vi.spyOn(service, "validateNameUniqueness").mockResolvedValue();
      vi.spyOn(service, "addEntity").mockResolvedValue(validTemplateWithRules.ID);
      vi.spyOn(service, "validateUniqueMccsAndGroups").mockImplementation((limits) => {
        const groupSet = new Set<string>();
        for (const limit of limits) {
          if (limit.mccGroups) {
            for (const group of limit.mccGroups) {
              const groupKey = `${group.ID}:${group.code}`;
              if (groupSet.has(groupKey)) {
                throw new HttpException(
                  `Duplicate MCC Group "${groupKey}" found across spending limit rules.`,
                  HttpStatus.BAD_REQUEST,
                );
              }
              groupSet.add(groupKey);
            }
          }
        }
      });

      await expect(
        controller.createEntity(mockContext, invalidTemplateWithDuplicateGroups),
      ).rejects.toThrowError('Duplicate MCC Group "1:Group1" found across spending limit rules.');

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(service.validateUniqueMccsAndGroups).toHaveBeenCalledWith(
        invalidTemplateWithDuplicateGroups?.rules?.limit,
      );
    });
  });
});
