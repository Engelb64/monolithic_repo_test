import { z } from "zod";

const periodDataSegment = z.object({
  total: z.number().default(0),
  onPlatform: z.number().default(0),
  offPlatform: z.number().default(0),
  bgColor: z.string().optional().nullable(),
  logo: z.string().optional().nullable(),
  bookingType: z.string().optional(),
});

const totalSpent = z.object({
  currentPeriod: periodDataSegment.optional(),
  previousPeriod: periodDataSegment.optional(),
  percentChange: z.number().nullable(),
});

const pieChartDataSegment = z.object({
  value: z.number().optional(),
  label: z.string().optional(),
  total: z.number().optional(),
  id: z.string().optional(),
});

const spentByMonthSegment = z.object({
  date: z.string(),
  total: z.number(),
});

export const travelInsights = z.object({
  totalSpent: totalSpent.optional(),
  airfareSpent: totalSpent.optional(),
  carSpent: totalSpent.optional(),
  hotelSpent: totalSpent.optional(),
  totalTravelers: totalSpent.optional(),
  spentByPlatform: z.array(pieChartDataSegment).optional(),
  spentByVendor: z.record(z.string(), periodDataSegment).optional(),
  spentByTraveler: z.record(z.string(), periodDataSegment).optional(),
  spentByMonth: z.array(spentByMonthSegment).optional(),
  policyCompliance: z.array(pieChartDataSegment).optional(),
  co2Emissions: totalSpent.optional(),
  averageCost: totalSpent.optional(),
  numberOfBookings: totalSpent.optional(),
  rentals: totalSpent.optional(),
  rideShare: totalSpent.optional(),
});

export type TravelInsights = z.infer<typeof travelInsights>;
export type PeriodDataSegment = z.infer<typeof periodDataSegment>;
