import type { IUser } from "@core/common";

import { prepareCards } from "./cards";
import { copyCostCenters } from "./costCenters";
import { copyExpenses } from "./expenses";
import { copyExpenseTypes } from "./expenseTypes";
import { copyFeatureToggles } from "./featureToggles";
import { copyFlagsAndPolicies } from "./flags";
import { copyFieldsAndValues } from "./forms";
import { copyGLAccounts } from "./generalLedger";
import { createTestOrg, getOrgByID } from "./orgs";
import { copyRules } from "./rules";
import type { IMappings, IOptions } from "./types";
import { copyUsers, createShadowFM } from "./users";

export async function copyOrg(options: IOptions): Promise<any> {
  const results: any = {
    org: {},
    featureToggles: {},
    glAccounts: {},
    costCenters: {},
    users: {},
    expenseTypes: {},
    rules: {},
    policies: {},
    flags: {},
    fields: {},
    cards: {},
    expenses: {},
  };
  const mappings: IMappings = {
    users: {},
    costCenters: {},
    cards: {},
    expenseTypes: {},
    flags: {},
    fields: {},
    glAccounts: {},
  };

  const { src, dest } = options;
  src.org = await getOrgByID(src);
  dest.org = await createTestOrg(dest, src.org);
  dest.orgID = dest.org.ID;
  results.org = dest.org;
  await copyFeatureToggles(src, dest, results);
  mappings.glAccounts = await copyGLAccounts(src, dest);
  mappings.costCenters = await copyCostCenters(src, dest);
  const [costCenter] = Object.values(mappings.costCenters);
  if (!costCenter) throw new Error("cost center is required to create shadow FM");
  await createShadowFM(dest, costCenter, results);
  const users: IUser[] = await copyUsers(src, dest);

  for (const user of users) {
    if (user.employeeID) {
      mappings.users[user.employeeID] = {
        ID: user.ID,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: user.roles,
      };
    }
  }

  mappings.expenseTypes = await copyExpenseTypes(src, dest, mappings.glAccounts);

  const rules = await copyRules({ src, dest, mappings, results });
  mappings.flags = await copyFlagsAndPolicies(src, dest, results);
  const fields = await copyFieldsAndValues({ src, dest, users: mappings.users, rules, results });

  const cards = await prepareCards(dest);

  for (const card of cards) {
    mappings.cards[card.cardholderID] = card;
  }

  for (const field of fields) {
    mappings.fields[field.oldID] = field.ID;
  }

  if (options.copyExpenses) {
    const expensesLimit = options.expensesLimit || 1000;
    await copyExpenses({ src, dest, limit: expensesLimit, mappers: mappings });
    results.expenses.copied = expensesLimit;
  }

  for (const key in mappings) {
    results[key].copied = 0;

    for (const item in mappings[key]) {
      results[key].copied++;
    }
  }

  return results;
}
