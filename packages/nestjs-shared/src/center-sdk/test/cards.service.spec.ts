import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CardsService } from "../cards.service";

describe("CardsService", () => {
  let service: CardsService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [CardsService],
    }).compile();

    service = await moduleRef.resolve<CardsService>(CardsService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });
});
