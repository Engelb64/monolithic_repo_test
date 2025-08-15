import { Injectable } from "@nestjs/common";
import { plainToInstance } from "class-transformer";

import { Time, Utils } from "@core/common";
import { ContextDto } from "@core/nestjs-shared";

import { ViewFilterDto } from "./dto/view-filter.dto";
import { ViewDto } from "./dto/view.dto";
import { ViewSchema, ViewsRepository } from "./views.repository";

@Injectable()
export class ViewsService {
  constructor(private readonly viewsRepository: ViewsRepository) {}

  private formatViewToResponse(item: ViewSchema): ViewDto {
    const ID = item.SK.split("#").pop();
    const plain = {
      ID,
      name: item.name,
      startDate: item.startDate,
      endDate: item.endDate,
      filters: item.filters.map((f) => plainToInstance(ViewFilterDto, f)),
    };
    return plainToInstance(ViewDto, plain);
  }

  private formatViewsToResponse(items: ViewSchema[]): ViewDto[] {
    return items.map((i) => this.formatViewToResponse(i));
  }

  private getDefaultView() {
    const defaultView = new ViewDto();

    const now = Time.now();
    const oneYearAgo = Time.DateTime.now().minus({ years: 1 }).setZone(Time.Zone.UTC).toISO();
    defaultView.ID = "DEFAULT";
    defaultView.endDate = now;
    defaultView.startDate = oneYearAgo;
    defaultView.filters = [];
    defaultView.name = "Default view";
    return defaultView;
  }

  async getViews(ctx: ContextDto) {
    const { ID: userId, orgID } = ctx.user;

    const PK = `ORGID#${orgID}`;
    const skPrefix = `INSIGHTS_VIEW#USERID#${userId}`;
    const response = await this.viewsRepository.table.query<ViewSchema>(PK, {
      beginsWith: skPrefix,
    });

    const defaultView = this.getDefaultView();
    const userViews = response.Items ?? [];
    const data = [defaultView, ...this.formatViewsToResponse(userViews)];

    return data;
  }

  async addView(ctx: ContextDto, view: ViewDto): Promise<void> {
    const { ID: userId, orgID } = ctx.user;
    const createViewParams = {
      PK: `ORGID#${orgID}`,
      SK: `INSIGHTS_VIEW#USERID#${userId}ID#${Utils.newID()}`,
      name: view.name,
      startDate: view.startDate,
      endDate: view.endDate,
      filters: view.filters,
    };
    await this.viewsRepository.entity.put(createViewParams);
  }

  async updateView(ctx: ContextDto, viewId: string, view: ViewDto): Promise<void> {
    const { ID: userId, orgID } = ctx.user;

    const updateViewParams = {
      PK: `ORGID#${orgID}`,
      SK: `INSIGHTS_VIEW#USERID#${userId}ID#${viewId}`,
      name: view.name,
      startDate: view.startDate,
      endDate: view.endDate,
      filters: view.filters,
    };
    await this.viewsRepository.entity.update(updateViewParams);
  }

  async deleteView(ctx: ContextDto, viewID: string): Promise<void> {
    const { ID: userId, orgID } = ctx.user;

    const deleteParams = {
      PK: `ORGID#${orgID}`,
      SK: `INSIGHTS_VIEW#USERID#${userId}ID#${viewID}`,
    };
    await this.viewsRepository.entity.delete(deleteParams);
  }
}
