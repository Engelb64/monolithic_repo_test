import { ask } from "@scripts/console";

import { Organizations, type IOrganization } from "@core/center-sdk";

export const selectOrganizations = async (ctx) => {
  console.group(
    "================================ Getting organizations ================================",
  );
  const organizations = (await Organizations.getOrganizationsPrivate(ctx)) as IOrganization[];
  const allOrganizations = organizations.sort((first, second) =>
    (first.name ?? "").localeCompare(second.name ?? ""),
  );
  console.log(`Found ${allOrganizations.length} organizations`);
  console.table(allOrganizations, ["ID", "name"]);
  console.log("");

  let selectedOrgsMap = {};
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const selection = await (Object.keys(selectedOrgsMap).length === 0
      ? ask(
          "Select an org from list above and enter row number or enter 'all' to run migration for all organizations",
        )
      : ask("To select another org enter its row number or press [Enter] to go to the next step"));
    if (selection === "all") {
      selectedOrgsMap = allOrganizations.reduce((res, item) => ((res[item?.ID] = item), res), {});
      break;
    }
    if (!selection) break;

    const selectedOrgIndex = Number(selection);
    const selectedOrg = allOrganizations[selectedOrgIndex];
    if (!Number.isNaN(selectedOrgIndex) && selectedOrg && !selectedOrgsMap[selectedOrg.ID]) {
      console.log(`Entered ${selectedOrgIndex}`);
      selectedOrgsMap[selectedOrg.ID] = selectedOrg;
    } else {
      console.error("Invalid value");
    }
  }
  console.log("Following organizations were selected for migration:");
  console.table(Object.values(selectedOrgsMap), ["ID", "name"]);
  console.groupEnd();
  return Object.keys(selectedOrgsMap);
};
