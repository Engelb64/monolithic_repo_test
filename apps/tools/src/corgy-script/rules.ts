import { RoleCode } from "@core/common";

import { Invoker } from "../utils/Invoker";
import type { IMappings, IOrgData } from "./types";

async function getRules(params: IOrgData): Promise<any[]> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("policies", slot || "stable", env);

  return (await invoker.send("GET", "/v3.0/rules", {
    query: { orgid: orgID, limit: 1000 },
  })) as any;
}

function getOneOf(data: any): any {
  const values = Object.values(data);
  const idx = Math.floor(Math.random() * (values.length - 1));
  return values[idx];
}

function getFirstFM(users: any): any {
  return Object.values(users).find((user: any) => user.roles.includes(RoleCode.FM));
}

function remapEvaluation(evaluation: any, mappings: IMappings): any {
  let { conditions, actions } = evaluation;
  const { users, costCenters, expenseTypes } = mappings;
  conditions = conditions.map((c) => {
    if (c.property === "userID") {
      const newUser = users[c.value] || getOneOf(users);
      c.value = newUser.ID;
    }

    if (c.property === "costCenterID") {
      c.value = costCenters[c.value] || getOneOf(costCenters);
    }

    if (c.property === "expenseTypeID") {
      c.value = expenseTypes[c.value] || getOneOf(expenseTypes);
    }

    return c;
  });

  actions = actions.map((action) => {
    if (action.approver) {
      if (action.approver.ID) {
        const newUser = users[action.approver.ID] || getFirstFM(users);
        action.approver.fullName = `${newUser?.firstName || "Unknown"} ${
          newUser?.lastName || "Unknown"
        }`;
        action.approver.ID = newUser?.ID || "Unknown";
      } else {
        delete action.approver;
      }
    }

    if (action.approvers) {
      action.approvers = action.approvers
        .map((approver) => {
          if (approver.ID) {
            const newUser = users[approver.ID];
            approver.fullName = `${newUser?.firstName || "Unknown"} ${
              newUser?.lastName || "Unknown"
            }`;
            approver.ID = newUser?.ID || "Unknown";
            return approver;
          }
          return null;
        })
        .filter((approver) => !!approver);
    }
    return action;
  });

  return { ...evaluation, conditions, actions };
}

async function setRules(params: IOrgData, rules: any, mappings: IMappings): Promise<any> {
  const { orgID, env, slot } = params;
  const invoker = new Invoker("policies", slot || "stable", env);
  const newRules: any[] = [];
  const errors: any = [];

  for (const rule of rules) {
    const userID = mappings.users[rule.creator]?.ID || "Unknown";
    invoker.setUser({
      ID: userID,
      roles: [RoleCode.FM],
      orgID,
    });

    const requestParams = {
      query: { orgid: orgID },
      body: {
        description: rule.description,
        effectiveDateTime: rule.effectiveDateTime,
        evaluation: remapEvaluation(rule.evaluation, mappings),
        type: rule.type,
      },
    };

    try {
      const result: any = await invoker.sendWithRetry({
        method: "POST",
        resourcePath: "/v3.0/rules",
        params: requestParams,
      });
      const oldID = rule.ID;
      newRules.push({ ...requestParams.body, oldID, ID: result.ID });
    } catch (e) {
      errors.push({
        originalID: rule.ID,
        description: rule.description,
        // @ts-expect-error TS18046
        cause: e.message || e.name || e,
      });
      console.log(`Could not create rule ${rule.description}, error:`, e);
    }
  }

  return { newRules, errors };
}

export async function copyRules({
  src,
  dest,
  mappings,
  results,
}: {
  dest: IOrgData;
  mappings: IMappings;
  results: any;
  src: IOrgData;
}): Promise<any[]> {
  console.log("Copying rules...");

  const srcRules = await getRules(src);
  const { newRules, errors } = await setRules(dest, srcRules, mappings);
  console.log(`Copied ${newRules.length} rules`);

  results.rules.errors = errors;
  return newRules;
}
