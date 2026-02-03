import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OrganizationsService } from "../organizations.service";

describe("OrganizationsService", () => {
  let service: OrganizationsService;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [OrganizationsService],
    }).compile();

    service = await moduleRef.resolve<OrganizationsService>(OrganizationsService);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("should be defined", () => {
    expect(service).toBeDefined();
  });
});
