import _forEach from "lodash/forEach";
import _groupBy from "lodash/groupBy";

export const getSearchOptionsFromFields = (fields) => {
  const baseOptions = [
    {
      id: "costCenterID",
      key: "costCenterName",
      label: "Cost Center",
    },
    {
      id: "merchant.name",
      key: "merchant.name",
      label: "Merchant",
    },
    {
      id: "expenseTypeID",
      key: "expenseTypeName",
      label: "Expense Type",
    },
    {
      id: "approvers",
      key: "approvers",
      label: "Approver",
    },
    {
      id: "expenseID",
      key: "expenseID",
      label: "Expense ID",
    },
  ];
  // filter those fields, that already exist in base search options
  const baseSearchFieldsIDs = new Set(baseOptions.map((field) => field.id));
  const filteredFields = fields.filter(({ property }) => !baseSearchFieldsIDs.has(property));
  // map them to search options
  const fieldsForSearchOptions = filteredFields.map((field) => ({
    id: field.property,
    key: field.property,
    label: field.name,
  }));

  // append options for recieved fields to base options
  return [...baseOptions, ...fieldsForSearchOptions];
};

export const prepareFilterQuery = (values) => {
  const params = {};
  const updateSearchField = (searchID, vals, operator) => {
    if (vals) {
      params[searchID] = { value: vals, operator };
    } else {
      delete params[searchID];
    }
  };

  const groupedFields = _groupBy(values, "field");
  _forEach(groupedFields, (vals, field) => {
    // vals[0] because vals is an Array of values equal by property
    updateSearchField(
      field,
      vals.map((val) => val.value),
      vals[0].operator || "contains",
    );
  });

  return params;
};
