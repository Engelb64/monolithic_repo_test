import _capitalize from "lodash/capitalize";
import _findIndex from "lodash/findIndex";
import _forEach from "lodash/forEach";

import { StatementApiUrls } from "../restApiUrls";

const ordinal = {
  1: "st",
  2: "nd",
  3: "rd",
};

const getPeriodLabel = (period) => {
  const f = (_, d0, d1) => ` ${d0}${d1}${(d0 !== "1" && ordinal[d1]) || "th"} `;
  return new Date(period)
    .toLocaleString("en-US", { dateStyle: "long" })
    .replace(/ (\d?)(\d), /i, f);
};

const getStatementList = (statementFiles) => {
  if (!statementFiles) return [];
  const statementList = [];
  _forEach(statementFiles, (file) => {
    const fileType = _capitalize(file.type);
    const idx = _findIndex(statementList, { ID: file.period });
    if (idx >= 0) {
      statementList[idx][`resource${fileType}`] = file.ID;
    } else {
      statementList.push({
        ID: file.period,
        period: file.period,
        periodLabel: getPeriodLabel(file.period),
        [`resource${fileType}`]: file.ID,
      });
    }
  });
  return statementList;
};

export const getAll = async (params, ctx) => {
  const { year } = params.arguments;
  const { data } = await ctx.axios.get(StatementApiUrls.getAll(year));
  const statements = getStatementList(data);
  return statements;
};

export default {
  getAll,
};
