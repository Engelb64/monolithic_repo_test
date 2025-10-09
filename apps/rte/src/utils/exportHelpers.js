import moment from "moment-timezone";

/**
 * Splits a date range into smaller chunks to prevent timeout issues
 * @param {moment.Moment} startDate - Start date
 * @param {moment.Moment} endDate - End date
 * @param {number} maxMonths - Maximum months per chunk (default: 3)
 * @returns {Array} Array of {start, end} date objects
 */
export const splitDateRangeIntoChunks = (startDate, endDate, maxMonths = 3) => {
  const chunks = [];
  let currentStart = moment(startDate);
  const end = moment(endDate);
  while (currentStart.isSameOrBefore(end)) {
    const currentEnd = moment.min(
      currentStart.clone().add(maxMonths, "months").subtract(1, "day"),
      end,
    );
    chunks.push({
      start: currentStart.clone(),
      end: currentEnd.clone(),
    });
    currentStart = currentEnd.clone().add(1, "day");
  }
  return chunks;
};

/**
 * Creates multiple export jobs for large date ranges
 * @param {Function} upsertAsyncJob - Function to create async jobs
 * @param {Object} baseVariables - Base variables for the export
 * @param {moment.Moment} startDate - Start date
 * @param {moment.Moment} endDate - End date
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
  const chunks = splitDateRangeIntoChunks(startDate, endDate, 3);
  const jobPromises = chunks.map(async (chunk, i) => {
    const chunkName = `${baseVariables.name} (Part ${i + 1}/${chunks.length})`;
    const chunkVariables = {
      ...baseVariables,
      name: chunkName,
      start: moment
        .tz(chunk.start.format("MM-DD-YYYY"), "MM-DD-YYYY", comdataTZ)
        .startOf("day")
        .format(),
      end: moment.tz(chunk.end.format("MM-DD-YYYY"), "MM-DD-YYYY", comdataTZ).endOf("day").format(),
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
 * @param {moment.Moment} startDate - Start date
 * @param {moment.Moment} endDate - End date
 * @param {number} thresholdMonths - Threshold in months (default: 3)
 * @returns {boolean} True if should be chunked
 */
export const shouldChunkDateRange = (startDate, endDate, thresholdMonths = 3) => {
  const monthsDiff = Math.abs(startDate.diff(endDate, "month"));
  return monthsDiff >= thresholdMonths;
};
