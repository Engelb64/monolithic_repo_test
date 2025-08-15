import { describe, expect, it } from "vitest";

import QuicksBooksOnlineDataConverters from "../lib/clients/QuickBooksOnlineDataConverters";
import QuickBooksOnlineRequests from "../lib/clients/QuickBooksOnlineRequests";

describe("QuickBooksOnlineDataConverters", () => {
  describe("convertGetCustomerResponse()", () => {
    it("should return an array of customers", () => {
      const response = {
        data: {
          QueryResponse: {
            Customer: [{ ID: "A" }, { ID: "B" }, { ID: "C" }],
          },
        },
      };

      const customers = QuicksBooksOnlineDataConverters.convertGetCustomerResponse(response);
      expect(customers.length).to.equal(3);
    });
  });

  describe("convertGetEmployeeResponse()", () => {
    it("should return an array of employees", () => {
      const response = {
        data: {
          QueryResponse: {
            Employee: [{ ID: "A" }, { ID: "B" }, { ID: "C" }],
          },
        },
      };

      const employees = QuicksBooksOnlineDataConverters.convertGetEmployeeResponse(response);
      expect(employees.length).to.equal(3);
    });
  });
});

describe("QuickBooksOnlineRequests", () => {
  describe("createGetCustomerQueryString()", () => {
    it("should return a query string that retrieves a customer from quickbooks", () => {
      const displayName = "John Doe";
      const query = QuickBooksOnlineRequests.createGetCustomerQueryString(displayName);

      expect(query).to.equal("SELECT * FROM customer WHERE DisplayName = 'John Doe'");
    });

    it("should escape special characters in the displayName", () => {
      const displayName = "Conan O'Brien";
      const query = QuickBooksOnlineRequests.createGetCustomerQueryString(displayName);

      expect(query).to.equal("SELECT * FROM customer WHERE DisplayName = 'Conan O\\'Brien'");
    });
  });

  describe("createGetEmployeeQueryString()", () => {
    it("should return a query string that retrieves an employee from quickbooks", () => {
      const firstName = "John";
      const lastName = "Doe";
      const query = QuickBooksOnlineRequests.createGetEmployeeQueryString(firstName, lastName);

      expect(query).to.equal(
        "SELECT * FROM employee WHERE GivenName = 'John' AND FamilyName = 'Doe'",
      );
    });

    it("should escape special characters in the firstName/lastName", () => {
      const firstName = "Conan";
      const lastName = "O'Brien";
      const query = QuickBooksOnlineRequests.createGetEmployeeQueryString(firstName, lastName);

      expect(query).to.equal(
        "SELECT * FROM employee WHERE GivenName = 'Conan' AND FamilyName = 'O\\'Brien'",
      );
    });
  });
});
