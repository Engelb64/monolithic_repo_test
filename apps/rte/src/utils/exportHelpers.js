import dayjs from "dayjs";
import isSameOrBefore from "dayjs/plugin/isSameOrBefore";
import minMax from "dayjs/plugin/minMax";
import timezone from "dayjs/plugin/timezone";
import utc from "dayjs/plugin/utc";

dayjs.extend(timezone);
dayjs.extend(utc);
dayjs.extend(minMax);
dayjs.extend(isSameOrBefore);

/**
 * Splits a date range into smaller chunks to prevent timeout issues
 * @param {dayjs.Dayjs} startDate - Start date
 * @param {dayjs.Dayjs} endDate - End date
 * @param {number} maxMonths - Maximum months per chunk (default: 12)
 * @returns {Array} Array of {start, end} date objects
 */
export const splitDateRangeIntoChunks = (startDate, endDate, maxMonths = 12) => {
  const chunks = [];
  let currentStart = dayjs.isDayjs(startDate) ? startDate : dayjs(startDate);
  const end = dayjs.isDayjs(endDate) ? endDate : dayjs(endDate);
  while (currentStart.isSame(end) || currentStart.isBefore(end)) {
    const currentEnd = dayjs.min(currentStart.add(maxMonths, "months").subtract(1, "day"), end);
    chunks.push({
      start: currentStart.clone(),
      end: currentEnd.clone(),
    });
    currentStart = currentEnd.add(1, "day");
  }
  return chunks;
};

/**
 * Creates multiple export jobs for large date ranges
 * @param {Function} upsertAsyncJob - Function to create async jobs
 * @param {Object} baseVariables - Base variables for the export
 * @param {dayjs.Dayjs} startDate - Start date
 * @param {dayjs.Dayjs} endDate - End date
 * @param {string} comdataTZ - Timezone
 * @returns {Promise<Array>} Array of job IDs
 */
export const createChunkedExportJobs = async (
  upsertAsyncJob,
  baseVariables,
  startDate,
  endDate,
  comdataTZ = "US/Central",
) => {
  // Convert to dayjs if they are moment objects
  const start = dayjs.isDayjs(startDate) ? startDate : dayjs(startDate);
  const end = dayjs.isDayjs(endDate) ? endDate : dayjs(endDate);
  const chunks = splitDateRangeIntoChunks(start, end, 12);

  const jobPromises = chunks.map(async (chunk, i) => {
    const chunkName = `${baseVariables.name} (Part ${i + 1}/${chunks.length})`;
    const chunkVariables = {
      ...baseVariables,
      name: chunkName,
      start: dayjs
        .tz(chunk.start.format("MM-DD-YYYY"), "MM-DD-YYYY", comdataTZ)
        .startOf("day")
        .format(),
      end: dayjs.tz(chunk.end.format("MM-DD-YYYY"), "MM-DD-YYYY", comdataTZ).endOf("day").format(),
    };
    try {
      // Extract jobType from baseVariables or use from parameter
      const { jobType: varJobType, ...varsWithoutJobType } = chunkVariables;
      await upsertAsyncJob({
        jobType: varJobType || baseVariables.jobType || "expenses.export",
        variables: varsWithoutJobType,
      }); // Note: We can't get the actual job ID from upsertAsyncJob
      // The job will be tracked in the async jobs list
      return `chunk-${i + 1}`;
    } catch (error) {
      window.console.error(`Failed to create export job for chunk ${i + 1}:`, error);
      throw error;
    }
  });
  const jobIds = await Promise.all(jobPromises);
  return jobIds;
};

/**
 * Checks if a date range should be chunked
 * @param {dayjs.Dayjs} startDate - Start date
 * @param {dayjs.Dayjs} endDate - End date
 * @param {number} thresholdMonths - Threshold in months (default: 12)
 * @returns {boolean} True if should be chunked
 */
export const shouldChunkDateRange = (startDate, endDate, thresholdMonths = 12) => {
  // Convert to dayjs if they are moment objects
  const start = dayjs.isDayjs(startDate) ? startDate : dayjs(startDate);
  const end = dayjs.isDayjs(endDate) ? endDate : dayjs(endDate);
  const monthsDiff = Math.abs(start.diff(end, "month"));

  return monthsDiff >= thresholdMonths;
};
