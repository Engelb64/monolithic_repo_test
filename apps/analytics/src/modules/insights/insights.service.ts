import { Injectable } from "@nestjs/common";
import { plainToInstance } from "class-transformer";

import { BookingType } from "@core/center-sdk";
import { Time } from "@core/common";
import { AppLogger, LambdaService, type ContextDto } from "@core/nestjs-shared";

import { FilterQueryParams, TinybirdService } from "../tinybird/tinybird.service";
import {
  GetInsightsRequestDto,
  PeriodDataSegmentDto,
  PieChartDataSegmentDto,
  SpentByMonthSegmentDto,
  TotalSpentDto,
  TravelInsightsDto,
  ViewName,
} from "./dto";
import type {
  ChartsWithPeriodInfoAir,
  ChartsWithPeriodInfoCar,
  ChartsWithPeriodInfoHotel,
  ChartsWithPeriodInfoOverview,
  TravelCategory,
} from "./types";

function formatDate(date: number) {
  const dateStr = date.toString();
  const year = dateStr.slice(0, 4);
  const month = dateStr.slice(4, 6);
  return `${year}-${month}`;
}

enum PipeName {
  TopTenTravelers = "top_ten_travelers",
  TopTenVendors = "top_ten_vendors",
  TotalByCategory = "total_by_category",
  NumberOfTravelers = "number_of_travelers",
  SpentByPlatform = "spent_by_platform",
  SpentByMonth = "spent_by_month",
  PolicyCompliance = "policy_compliance",
  CO2Emissions = "co2_emissions",
  NumberOfBookings = "number_of_bookings",
  AverageCost = "average_cost",
  RideShare = "ride_share",
  Rentals = "rentals",
}

@Injectable()
export class InsightsService {
  private readonly chartsWithPeriodInfoOverview: ChartsWithPeriodInfoOverview[] = [
    "totalSpent",
    "airfareSpent",
    "carSpent",
    "hotelSpent",
    "totalTravelers",
  ];

  private readonly chartsWithPeriodInfoAir: ChartsWithPeriodInfoAir[] = [
    "totalSpent",
    "totalTravelers",
    "averageCost",
    "numberOfBookings",
  ];

  private readonly chartsWithPeriodInfoCar: ChartsWithPeriodInfoCar[] = [
    "totalSpent",
    "totalTravelers",
    "averageCost",
    "rentals",
    "rideShare",
  ];

  private readonly chartsWithPeriodInfoHotel: ChartsWithPeriodInfoHotel[] = [
    "totalSpent",
    "totalTravelers",
    "averageCost",
    "numberOfBookings",
  ];

  constructor(
    private readonly logger: AppLogger,
    private readonly tinybirdService: TinybirdService,
    private readonly lambdaService: LambdaService,
  ) {}

  private async getTotalSpentByCategory(ctx: ContextDto, queryParams: FilterQueryParams) {
    const totalByCategory = await this.tinybirdService.query<{
      data: { bookingType: TravelCategory; total: number }[];
    }>(ctx, PipeName.TotalByCategory, queryParams);

    const initialData = {
      totalSpent: {
        total: 0,
      },
      airfareSpent: {
        total: 0,
      },
      carSpent: {
        total: 0,
      },
      hotelSpent: {
        total: 0,
      },
    };

    const propertyMap: Record<TravelCategory, keyof typeof initialData> = {
      airfare: "airfareSpent",
      vehicleRental: "carSpent",
      hotel: "hotelSpent",
      misc: "carSpent",
    };
    const result = totalByCategory.data.reduce((acc, { total, bookingType }) => {
      const prop = propertyMap[bookingType];
      acc[prop].total += total;
      acc.totalSpent.total += total;
      return acc;
    }, initialData);

    return result;
  }

  private combinePeriodsData(currentPeriodTotal: number, prevPeriodTotal: number): TotalSpentDto {
    const totalSpend = new TotalSpentDto();

    totalSpend.currentPeriod.total = currentPeriodTotal;
    totalSpend.previousPeriod.total = prevPeriodTotal;

    let percentChange: number | null = null;

    if (currentPeriodTotal && prevPeriodTotal) {
      percentChange = ((currentPeriodTotal - prevPeriodTotal) / prevPeriodTotal) * 100;
    }

    if (currentPeriodTotal && !prevPeriodTotal) {
      percentChange = 100;
    }

    if (percentChange !== null) {
      totalSpend.percentChange = Math.ceil(percentChange);
    }
    return totalSpend;
  }

  public async getTravelersInfo(
    ctx: ContextDto,
    travelerIDs: string[],
  ): Promise<Record<string, { avatarBackgroundColor: string; fullName: string }>> {
    const body = { userIDs: travelerIDs, orgID: ctx.user.orgID, includeArchived: true };
    const params = {
      httpMethod: "POST",
      resourcePath: "/v3.0/batch/private",
      body,
    };
    const { body: users } = await this.lambdaService.invokeLambda<{ body: any[] }>(
      ctx,
      "users",
      params,
    );
    return users.reduce((acc, curr) => {
      acc[curr.ID] = {
        fullName: `${curr.firstName} ${curr.lastName}`,
        avatarBackgroundColor: curr.avatarBackgroundColor,
      };
      return acc;
    }, {});
  }

  private async getNumberOfTravelers(ctx: ContextDto, queryParams: FilterQueryParams) {
    const totalTravelers = await this.tinybirdService.query<{
      data: { totalTravelers: number }[];
    }>(ctx, PipeName.NumberOfTravelers, queryParams);

    const result = {
      totalTravelers: {
        total: totalTravelers.data[0]?.totalTravelers ?? 0,
      },
    };
    return result;
  }

  private async getSpentByPlatform(ctx: ContextDto, queryParams: FilterQueryParams) {
    const totalByPlatform = await this.tinybirdService.query<{
      data: { id: string; label: string; value: number }[];
    }>(ctx, PipeName.SpentByPlatform, queryParams);
    const totalSpent = totalByPlatform.data.reduce(
      (acc, curr) => ((acc.value += curr.value), acc),
      {
        id: "Total",
        label: "Total",
        value: 0,
      },
    );
    return [...totalByPlatform.data, totalSpent];
  }

  private async getSpentByVendor(ctx: ContextDto, queryParams: FilterQueryParams) {
    const totalByVendor = await this.tinybirdService.query<{
      data: {
        bookingPlatform: "offPlatform" | "onPlatform";
        bookingType: BookingType;
        merchantLogo: string | null;
        merchantName: string;
        total: number;
      }[];
    }>(ctx, PipeName.TopTenVendors, queryParams);

    const result = totalByVendor.data.reduce(
      (acc, { total, merchantName, bookingPlatform, merchantLogo, bookingType }) => {
        if (!acc[merchantName]) {
          acc[merchantName] = {
            total: 0,
            onPlatform: 0,
            offPlatform: 0,
            logo: merchantLogo,
          };
        }

        acc[merchantName].bookingType =
          bookingType === BookingType.misc ? BookingType.vehicleRental : bookingType;
        acc[merchantName].total += total;
        acc[merchantName][bookingPlatform] += total;
        return acc;
      },
      {},
    );
    return result;
  }

  private async getSpentByTraveler(ctx: ContextDto, queryParams: FilterQueryParams) {
    const totalByTraveler = await this.tinybirdService.query<{
      data: { bookingPlatform: string; total: number; travelerID: string }[];
    }>(ctx, PipeName.TopTenTravelers, queryParams);

    const travelerIDs = totalByTraveler.data.reduce<string[]>((acc, { travelerID }) => {
      if (travelerID !== "Unspecified Traveler") {
        acc.push(travelerID);
      }
      return acc;
    }, []);

    const travelersMap = await this.getTravelersInfo(ctx, travelerIDs);

    const result = totalByTraveler.data.reduce((acc, { total, travelerID, bookingPlatform }) => {
      const traveler = travelersMap[travelerID];
      const travelerName = traveler?.fullName ?? "Unspecified Traveler";
      const bgColor: string | null = traveler?.avatarBackgroundColor ?? null;

      if (!acc[travelerName]) {
        acc[travelerName] = {
          total: 0,
          onPlatform: 0,
          offPlatform: 0,
          bgColor,
        };
      }

      acc[travelerName].total += total;
      acc[travelerName][bookingPlatform] += total;
      return acc;
    }, {});
    return result;
  }

  private async getTotalSpentByMonth(ctx: ContextDto, queryParams: FilterQueryParams) {
    const totalByMonth = await this.tinybirdService.query<{
      data: { date: number; total: number }[];
    }>(ctx, PipeName.SpentByMonth, queryParams);
    return totalByMonth.data.map(({ total, date }) => ({ total, date: formatDate(date) }));
  }

  private async getPolicyCompliance(ctx: ContextDto, queryParams: FilterQueryParams) {
    const policyCompliance = await this.tinybirdService.query<{
      data: { id: string; label: string; value: number }[];
    }>(ctx, PipeName.PolicyCompliance, queryParams);
    const totalSpent = policyCompliance.data.reduce(
      (acc, curr) => ((acc.value += curr.value), acc),
      {
        id: "Total",
        label: "Total",
        value: 0,
      },
    );
    return [...policyCompliance.data, totalSpent];
  }

  private async getCO2Emissions(ctx: ContextDto, queryParams: FilterQueryParams) {
    const co2Emissions = await this.tinybirdService.query<{ data: { co2Emissions: number }[] }>(
      ctx,
      PipeName.CO2Emissions,
      queryParams,
    );
    return { co2Emissions: { total: co2Emissions.data[0]?.co2Emissions ?? 0 } };
  }

  private async getNumberOfBookings(ctx: ContextDto, queryParams: FilterQueryParams) {
    const numberOfBookings = await this.tinybirdService.query<{ data: { total: number }[] }>(
      ctx,
      PipeName.NumberOfBookings,
      queryParams,
    );
    return { numberOfBookings: { total: numberOfBookings.data[0]?.total ?? 0 } };
  }

  private async getAverageCost(ctx: ContextDto, queryParams: FilterQueryParams) {
    const averageCost = await this.tinybirdService.query<{ data: { total: number }[] }>(
      ctx,
      PipeName.AverageCost,
      queryParams,
    );
    return { averageCost: { total: averageCost.data[0]?.total ?? 0 } };
  }

  private async getRideShare(ctx: ContextDto, queryParams: FilterQueryParams) {
    const rideShare = await this.tinybirdService.query<{ data: { total: number }[] }>(
      ctx,
      PipeName.RideShare,
      queryParams,
    );
    return { rideShare: { total: rideShare.data[0]?.total ?? 0 } };
  }

  private async getRentals(ctx: ContextDto, queryParams: FilterQueryParams) {
    const rentals = await this.tinybirdService.query<{ data: { total: number }[] }>(
      ctx,
      PipeName.Rentals,
      queryParams,
    );
    return { rentals: { total: rentals.data[0]?.total ?? 0 } };
  }

  private async getTravelInsightsOverview(
    ctx: ContextDto,
    filter: GetInsightsRequestDto,
  ): Promise<TravelInsightsDto> {
    const { startDate, endDate, filterParameters } = filter;
    const bookingType = [
      BookingType.airfare,
      BookingType.vehicleRental,
      BookingType.hotel,
      BookingType.misc,
    ];

    const queryParams = this.tinybirdService.formatFiltersToQueryParams(ctx, filterParameters);

    const filterQueryParams: FilterQueryParams = {
      ...queryParams,
      bookingType,
      startDate: Time.normalizeDateTime(startDate) ?? startDate,
      endDate: Time.normalizeDateTime(endDate) ?? endDate,
      orgID: ctx.user.orgID,
    };

    const promises: [
      ReturnType<typeof this.getTotalSpentByCategory>,
      ReturnType<typeof this.getNumberOfTravelers>,
      ReturnType<typeof this.getTotalSpentByMonth>,
      ReturnType<typeof this.getSpentByPlatform>,
      ReturnType<typeof this.getSpentByTraveler>,
      ReturnType<typeof this.getPolicyCompliance>,
      ReturnType<typeof this.getSpentByVendor>,
    ] = [
      this.getTotalSpentByCategory(ctx, filterQueryParams),
      this.getNumberOfTravelers(ctx, filterQueryParams),
      this.getTotalSpentByMonth(ctx, filterQueryParams),
      this.getSpentByPlatform(ctx, filterQueryParams),
      this.getSpentByTraveler(ctx, filterQueryParams),
      this.getPolicyCompliance(ctx, filterQueryParams),
      this.getSpentByVendor(ctx, filterQueryParams),
    ];

    const [
      totalByCategory,
      numberOfTravelers,
      spentByMonth,
      spentByPlatform,
      spentByTraveler,
      policyCompliance,
      spentByVendor,
    ] = await Promise.all(promises);

    const result = new TravelInsightsDto();

    const periodDataCurrent: Record<ChartsWithPeriodInfoOverview, { total: number }> = {
      ...totalByCategory,
      ...numberOfTravelers,
    };
    let periodDataPrev: Record<ChartsWithPeriodInfoOverview, { total: number }>;
    const { previousStartDate, previousEndDate } = Time.getPreviousPeriod(startDate, endDate);
    if (previousStartDate && previousEndDate) {
      const prevPeriodFilter = {
        ...filterQueryParams,
        startDate: Time.normalizeDateTime(previousStartDate)!,
        endDate: Time.normalizeDateTime(previousEndDate)!,
      };

      const promisesPrevPeriod: [
        ReturnType<typeof this.getTotalSpentByCategory>,
        ReturnType<typeof this.getNumberOfTravelers>,
      ] = [
        this.getTotalSpentByCategory(ctx, prevPeriodFilter),
        this.getNumberOfTravelers(ctx, prevPeriodFilter),
      ];

      const [totalByCategoryPrev, numberOfTravelersPrev] = await Promise.all(promisesPrevPeriod);

      periodDataPrev = {
        ...totalByCategoryPrev,
        ...numberOfTravelersPrev,
      };
    } else {
      this.logger.error(ctx, "Failed to get previous period date range.", { startDate, endDate });
    }

    this.chartsWithPeriodInfoOverview.forEach((chart) => {
      const currentTotal = periodDataCurrent[chart]?.total ?? 0;
      const prevTotal = periodDataPrev?.[chart]?.total ?? 0;
      result[chart] = this.combinePeriodsData(currentTotal, prevTotal);
    });

    for (const traveler in spentByTraveler) {
      result.spentByTraveler ??= {};
      result.spentByTraveler[traveler] = plainToInstance(
        PeriodDataSegmentDto,
        spentByTraveler[traveler],
      );
    }
    for (const vendor in spentByVendor) {
      result.spentByVendor ??= {};
      result.spentByVendor[vendor] = plainToInstance(PeriodDataSegmentDto, spentByVendor[vendor]);
    }
    result.policyCompliance = plainToInstance(PieChartDataSegmentDto, policyCompliance);
    result.spentByPlatform = plainToInstance(PieChartDataSegmentDto, spentByPlatform);
    result.spentByMonth = plainToInstance(SpentByMonthSegmentDto, spentByMonth);

    return result;
  }

  private async getTravelInsightsHotel(
    ctx: ContextDto,
    filter: GetInsightsRequestDto,
  ): Promise<TravelInsightsDto> {
    const { startDate, endDate, filterParameters } = filter;
    const bookingType = [BookingType.hotel];

    const queryParams = this.tinybirdService.formatFiltersToQueryParams(ctx, filterParameters);

    const filterQueryParams: FilterQueryParams = {
      ...queryParams,
      bookingType,
      startDate: Time.normalizeDateTime(startDate) ?? startDate,
      endDate: Time.normalizeDateTime(endDate) ?? endDate,
      orgID: ctx.user.orgID,
    };

    const promises: [
      ReturnType<typeof this.getTotalSpentByCategory>,
      ReturnType<typeof this.getNumberOfBookings>,
      ReturnType<typeof this.getAverageCost>,
      ReturnType<typeof this.getNumberOfTravelers>,
      ReturnType<typeof this.getTotalSpentByMonth>,
      ReturnType<typeof this.getSpentByPlatform>,
      ReturnType<typeof this.getSpentByTraveler>,
      ReturnType<typeof this.getPolicyCompliance>,
      ReturnType<typeof this.getSpentByVendor>,
    ] = [
      this.getTotalSpentByCategory(ctx, filterQueryParams),
      this.getNumberOfBookings(ctx, filterQueryParams),
      this.getAverageCost(ctx, filterQueryParams),
      this.getNumberOfTravelers(ctx, filterQueryParams),
      this.getTotalSpentByMonth(ctx, filterQueryParams),
      this.getSpentByPlatform(ctx, filterQueryParams),
      this.getSpentByTraveler(ctx, filterQueryParams),
      this.getPolicyCompliance(ctx, filterQueryParams),
      this.getSpentByVendor(ctx, filterQueryParams),
    ];

    const [
      totalByCategory,
      numberOfBookings,
      averageCost,
      numberOfTravelers,
      spentByMonth,
      spentByPlatform,
      spentByTraveler,
      policyCompliance,
      spentByVendor,
    ] = await Promise.all(promises);

    const result = new TravelInsightsDto();

    const periodDataCurrent: Record<ChartsWithPeriodInfoHotel, { total: number }> = {
      ...totalByCategory,
      ...numberOfTravelers,
      ...numberOfBookings,
      ...averageCost,
    };
    let periodDataPrev: Record<ChartsWithPeriodInfoHotel, { total: number }>;
    const { previousStartDate, previousEndDate } = Time.getPreviousPeriod(startDate, endDate);
    if (previousStartDate && previousEndDate) {
      const prevPeriodFilter = {
        ...filterQueryParams,
        startDate: Time.normalizeDateTime(previousStartDate)!,
        endDate: Time.normalizeDateTime(previousEndDate)!,
      };

      const promisesPrevPeriod: [
        ReturnType<typeof this.getTotalSpentByCategory>,
        ReturnType<typeof this.getNumberOfBookings>,
        ReturnType<typeof this.getAverageCost>,
        ReturnType<typeof this.getNumberOfTravelers>,
      ] = [
        this.getTotalSpentByCategory(ctx, prevPeriodFilter),
        this.getNumberOfBookings(ctx, prevPeriodFilter),
        this.getAverageCost(ctx, prevPeriodFilter),
        this.getNumberOfTravelers(ctx, prevPeriodFilter),
      ];

      const [totalByCategoryPrev, numberOfBookingsPrev, averageCostPrev, numberOfTravelersPrev] =
        await Promise.all(promisesPrevPeriod);

      periodDataPrev = {
        ...totalByCategoryPrev,
        ...numberOfTravelersPrev,
        ...numberOfBookingsPrev,
        ...averageCostPrev,
      };
    } else {
      this.logger.error(ctx, "Failed to get previous period date range.", { startDate, endDate });
    }

    this.chartsWithPeriodInfoHotel.forEach((chart) => {
      const currentTotal = periodDataCurrent[chart]?.total ?? 0;
      const prevTotal = periodDataPrev?.[chart]?.total ?? 0;
      result[chart] = this.combinePeriodsData(currentTotal, prevTotal);
    });

    for (const traveler in spentByTraveler) {
      result.spentByTraveler ??= {};
      result.spentByTraveler[traveler] = plainToInstance(
        PeriodDataSegmentDto,
        spentByTraveler[traveler],
      );
    }
    for (const vendor in spentByVendor) {
      result.spentByVendor ??= {};
      result.spentByVendor[vendor] = plainToInstance(PeriodDataSegmentDto, spentByVendor[vendor]);
    }
    result.policyCompliance = plainToInstance(PieChartDataSegmentDto, policyCompliance);
    result.spentByPlatform = plainToInstance(PieChartDataSegmentDto, spentByPlatform);
    result.spentByMonth = plainToInstance(SpentByMonthSegmentDto, spentByMonth);

    return result;
  }

  private async getTravelInsightsCar(
    ctx: ContextDto,
    filter: GetInsightsRequestDto,
  ): Promise<TravelInsightsDto> {
    const { startDate, endDate, filterParameters } = filter;
    /**
     * Uber/Lyft/ride shares uses this MCC - ["4121", " LIMOUSINES AND TAXIC"]
     * which is considered "Misc".
     */
    const bookingType = [BookingType.vehicleRental, BookingType.misc];

    const queryParams = this.tinybirdService.formatFiltersToQueryParams(ctx, filterParameters);

    const filterQueryParams: FilterQueryParams = {
      ...queryParams,
      bookingType,
      startDate: Time.normalizeDateTime(startDate) ?? startDate,
      endDate: Time.normalizeDateTime(endDate) ?? endDate,
      orgID: ctx.user.orgID,
    };

    const promises: [
      ReturnType<typeof this.getTotalSpentByCategory>,
      ReturnType<typeof this.getRentals>,
      ReturnType<typeof this.getAverageCost>,
      ReturnType<typeof this.getTotalSpentByMonth>,
      ReturnType<typeof this.getSpentByPlatform>,
      ReturnType<typeof this.getRideShare>,
      ReturnType<typeof this.getNumberOfTravelers>,
      ReturnType<typeof this.getSpentByTraveler>,
      ReturnType<typeof this.getPolicyCompliance>,
      ReturnType<typeof this.getSpentByVendor>,
    ] = [
      this.getTotalSpentByCategory(ctx, { ...filterQueryParams }),
      this.getRentals(ctx, {
        ...filterQueryParams,
        bookingType: [BookingType.vehicleRental],
      }),
      this.getAverageCost(ctx, {
        ...filterQueryParams,
        bookingType: [BookingType.vehicleRental],
      }),
      this.getTotalSpentByMonth(ctx, filterQueryParams),
      this.getSpentByPlatform(ctx, filterQueryParams),
      this.getRideShare(ctx, {
        ...filterQueryParams,
        bookingType: [BookingType.misc],
      }),
      this.getNumberOfTravelers(ctx, filterQueryParams),
      this.getSpentByTraveler(ctx, filterQueryParams),
      this.getPolicyCompliance(ctx, filterQueryParams),
      this.getSpentByVendor(ctx, filterQueryParams),
    ];

    const [
      totalByCategory,
      rentals,
      averageCost,
      spentByMonth,
      spentByPlatform,
      rideShare,
      numberOfTravelers,
      spentByTraveler,
      policyCompliance,
      spentByVendor,
    ] = await Promise.all(promises);

    const result = new TravelInsightsDto();

    const periodDataCurrent: Record<ChartsWithPeriodInfoCar, { total: number }> = {
      ...totalByCategory,
      ...numberOfTravelers,
      ...averageCost,
      ...rentals,
      ...rideShare,
    };
    let periodDataPrev: Record<ChartsWithPeriodInfoCar, { total: number }>;
    const { previousStartDate, previousEndDate } = Time.getPreviousPeriod(startDate, endDate);
    if (previousStartDate && previousEndDate) {
      const prevPeriodFilter = {
        ...filterQueryParams,
        startDate: Time.normalizeDateTime(previousStartDate)!,
        endDate: Time.normalizeDateTime(previousEndDate)!,
      };

      const promisesPrevPeriod: [
        ReturnType<typeof this.getTotalSpentByCategory>,
        ReturnType<typeof this.getNumberOfTravelers>,
        ReturnType<typeof this.getAverageCost>,
        ReturnType<typeof this.getRentals>,
        ReturnType<typeof this.getRideShare>,
      ] = [
        this.getTotalSpentByCategory(ctx, prevPeriodFilter),
        this.getNumberOfTravelers(ctx, prevPeriodFilter),
        this.getAverageCost(ctx, {
          ...prevPeriodFilter,
          bookingType: [BookingType.vehicleRental],
        }),
        this.getRentals(ctx, {
          ...prevPeriodFilter,
          bookingType: [BookingType.vehicleRental],
        }),
        this.getRideShare(ctx, {
          ...prevPeriodFilter,
          bookingType: [BookingType.misc],
        }),
      ];

      const [
        totalByCategoryPrev,
        numberOfTravelersPrev,
        averageCostPrev,
        rentalsPrev,
        rideSharePrev,
      ] = await Promise.all(promisesPrevPeriod);

      periodDataPrev = {
        ...totalByCategoryPrev,
        ...numberOfTravelersPrev,
        ...averageCostPrev,
        ...rentalsPrev,
        ...rideSharePrev,
      };
    } else {
      this.logger.error(ctx, "Failed to get previous period date range.", { startDate, endDate });
    }

    this.chartsWithPeriodInfoCar.forEach((chart) => {
      const currentTotal = periodDataCurrent[chart]?.total ?? 0;
      const prevTotal = periodDataPrev?.[chart]?.total ?? 0;
      result[chart] = this.combinePeriodsData(currentTotal, prevTotal);
    });

    for (const traveler in spentByTraveler) {
      result.spentByTraveler ??= {};
      result.spentByTraveler[traveler] = plainToInstance(
        PeriodDataSegmentDto,
        spentByTraveler[traveler],
      );
    }
    for (const vendor in spentByVendor) {
      result.spentByVendor ??= {};
      result.spentByVendor[vendor] = plainToInstance(PeriodDataSegmentDto, spentByVendor[vendor]);
    }
    result.policyCompliance = plainToInstance(PieChartDataSegmentDto, policyCompliance);
    result.spentByPlatform = plainToInstance(PieChartDataSegmentDto, spentByPlatform);
    result.spentByMonth = plainToInstance(SpentByMonthSegmentDto, spentByMonth);

    return result;
  }

  private async getTravelInsightsAirfare(
    ctx: ContextDto,
    filter: GetInsightsRequestDto,
  ): Promise<TravelInsightsDto> {
    const { startDate, endDate, filterParameters } = filter;
    const bookingType = [BookingType.airfare];

    const queryParams = this.tinybirdService.formatFiltersToQueryParams(ctx, filterParameters);

    const filterQueryParams: FilterQueryParams = {
      ...queryParams,
      bookingType,
      startDate: Time.normalizeDateTime(startDate) ?? startDate,
      endDate: Time.normalizeDateTime(endDate) ?? endDate,
      orgID: ctx.user.orgID,
    };

    const promises: [
      ReturnType<typeof this.getTotalSpentByCategory>,
      ReturnType<typeof this.getNumberOfBookings>,
      ReturnType<typeof this.getAverageCost>,
      ReturnType<typeof this.getTotalSpentByMonth>,
      ReturnType<typeof this.getSpentByPlatform>,
      ReturnType<typeof this.getNumberOfTravelers>,
      ReturnType<typeof this.getSpentByTraveler>,
      ReturnType<typeof this.getPolicyCompliance>,
      ReturnType<typeof this.getSpentByVendor>,
    ] = [
      this.getTotalSpentByCategory(ctx, filterQueryParams),
      this.getNumberOfBookings(ctx, filterQueryParams),
      this.getAverageCost(ctx, filterQueryParams),
      this.getTotalSpentByMonth(ctx, filterQueryParams),
      this.getSpentByPlatform(ctx, filterQueryParams),
      this.getNumberOfTravelers(ctx, filterQueryParams),
      this.getSpentByTraveler(ctx, filterQueryParams),
      this.getPolicyCompliance(ctx, filterQueryParams),
      this.getSpentByVendor(ctx, filterQueryParams),
    ];

    const [
      totalByCategory,
      numberOfBookings,
      averageCost,
      spentByMonth,
      spentByPlatform,
      numberOfTravelers,
      spentByTraveler,
      policyCompliance,
      spentByVendor,
    ] = await Promise.all(promises);

    const result = new TravelInsightsDto();

    const periodDataCurrent: Record<ChartsWithPeriodInfoAir, { total: number }> = {
      ...totalByCategory,
      ...numberOfTravelers,
      ...averageCost,
      ...numberOfBookings,
    };
    let periodDataPrev: Record<ChartsWithPeriodInfoAir, { total: number }>;
    const { previousStartDate, previousEndDate } = Time.getPreviousPeriod(startDate, endDate);
    if (previousStartDate && previousEndDate) {
      const prevPeriodFilter = {
        ...filterQueryParams,
        startDate: Time.normalizeDateTime(previousStartDate)!,
        endDate: Time.normalizeDateTime(previousEndDate)!,
      };

      const promisesPrevPeriod: [
        ReturnType<typeof this.getTotalSpentByCategory>,
        ReturnType<typeof this.getNumberOfTravelers>,
        ReturnType<typeof this.getAverageCost>,
        ReturnType<typeof this.getNumberOfBookings>,
      ] = [
        this.getTotalSpentByCategory(ctx, prevPeriodFilter),
        this.getNumberOfTravelers(ctx, prevPeriodFilter),
        this.getAverageCost(ctx, prevPeriodFilter),
        this.getNumberOfBookings(ctx, prevPeriodFilter),
      ];

      const [totalByCategoryPrev, numberOfTravelersPrev, averageCostPrev, numberOfBookingsPrev] =
        await Promise.all(promisesPrevPeriod);

      periodDataPrev = {
        ...totalByCategoryPrev,
        ...numberOfTravelersPrev,
        ...averageCostPrev,
        ...numberOfBookingsPrev,
      };
    } else {
      this.logger.error(ctx, "Failed to get previous period date range.", { startDate, endDate });
    }

    this.chartsWithPeriodInfoAir.forEach((chart) => {
      const currentTotal = periodDataCurrent[chart]?.total ?? 0;
      const prevTotal = periodDataPrev?.[chart]?.total ?? 0;
      result[chart] = this.combinePeriodsData(currentTotal, prevTotal);
    });

    for (const traveler in spentByTraveler) {
      result.spentByTraveler ??= {};
      result.spentByTraveler[traveler] = plainToInstance(
        PeriodDataSegmentDto,
        spentByTraveler[traveler],
      );
    }
    for (const vendor in spentByVendor) {
      result.spentByVendor ??= {};
      result.spentByVendor[vendor] = plainToInstance(PeriodDataSegmentDto, spentByVendor[vendor]);
    }
    result.policyCompliance = plainToInstance(PieChartDataSegmentDto, policyCompliance);
    result.spentByPlatform = plainToInstance(PieChartDataSegmentDto, spentByPlatform);
    result.spentByMonth = plainToInstance(SpentByMonthSegmentDto, spentByMonth);

    return result;
  }

  async getInsights(
    ctx: ContextDto,
    viewName: ViewName,
    filter: GetInsightsRequestDto,
  ): Promise<TravelInsightsDto> {
    switch (viewName) {
      case ViewName.travelAll: {
        return await this.getTravelInsightsOverview(ctx, filter);
      }
      case ViewName.travelAirfare: {
        return await this.getTravelInsightsAirfare(ctx, filter);
      }
      case ViewName.travelCar: {
        return await this.getTravelInsightsCar(ctx, filter);
      }
      case ViewName.travelHotel: {
        return await this.getTravelInsightsHotel(ctx, filter);
      }
      default: {
        this.logger.error(ctx, "Invalid viewName", { viewName });
        throw new Error("Invalid viewName");
      }
    }
  }
}
