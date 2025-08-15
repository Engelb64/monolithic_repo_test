import SQLString from "sqlstring";

export default {
  createGetCustomerQueryString: (displayName: string): string => {
    return SQLString.format("SELECT * FROM customer WHERE DisplayName = ?", [displayName.trim()]);
  },

  createGetEmployeeQueryString: (firstName: string, lastName: string): string => {
    return SQLString.format("SELECT * FROM employee WHERE GivenName = ? AND FamilyName = ?", [
      firstName.trim(),
      lastName.trim(),
    ]);
  },
};
