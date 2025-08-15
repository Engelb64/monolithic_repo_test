import _ from "lodash";

export const NetSuiteSOAPResponses = {
  getFirstRecord(responseJSON: any): any {
    const records = NetSuiteSOAPResponses.getRecords(responseJSON);
    return records[0];
  },

  getRecords(responseJSON: any): any {
    const readResponse = _.get(
      responseJSON,
      "soapenv:Envelope.soapenv:Body[0].getResponse[0].readResponse[0]",
    );
    return _.get(readResponse, "record");
  },

  isSuccess(responseJSON): boolean {
    const readResponse = _.get(
      responseJSON,
      "soapenv:Envelope.soapenv:Body[0].getResponse[0].readResponse[0]",
    );
    const success = _.get(readResponse, "platformCore:status[0][$].isSuccess");
    return success === "true";
  },

  vendorBillXMLtoJSON(responseJSON) {
    const record = NetSuiteSOAPResponses.getFirstRecord(responseJSON);

    return {
      id: _.get(record, '["$"].internalId'),
      createdDate: _.get(record, "tranPurch:createdDate[0]"),
      customForm: {
        id: _.get(record, 'tranPurch:customForm[0]["$"].internalId'),
        name: _.get(record, "tranPurch:customForm[0].platformCore:name[0]"),
      },
      dueDate: _.get(record, "tranPurch:dueDate[0]"),
      entity: {
        id: _.get(record, 'tranPurch:entity[0]["$"].internalId'),
        name: _.get(record, "tranPurch:entity[0].platformCore:name[0]"),
      },
      expenseList: _.map(_.get(record, "tranPurch:expenseList"), (expense) => {
        return {
          line: _.get(expense, "tranPurch:expense[0].tranPurch:line[0]"),
          account: {
            id: _.get(expense, 'tranPurch:expense[0].tranPurch:account[0]["$"].internalId'),
            name: _.get(expense, "tranPurch:expense[0].tranPurch:account[0].platformCore:name[0]"),
          },
          amount: _.get(expense, "tranPurch:expense[0].tranPurch:amount[0]"),
          department: {
            id: _.get(expense, 'tranPurch:expense[0].tranPurch:department[0]["$"].internalId'),
            name: _.get(
              expense,
              "tranPurch:expense[0].tranPurch:department[0].platformCore:name[0]",
            ),
          },
          isBillable: _.get(expense, "tranPurch:expense[0].tranPurch:isBillable[0]"),
          memo: _.get(expense, "tranPurch:expense[0].tranPurch:memo[0]"),
        };
      }),
      externalId: _.get(record, '["$"].externalId'),
      lastModifiedDate: _.get(record, "tranPurch:lastModifiedDate[0]"),
      subsidiary: {
        id: _.get(record, 'tranPurch:subsidiary[0]["$"].internalId'),
        name: _.get(record, "tranPurch:subsidiary[0].platformCore:name[0]"),
      },
      tranDate: _.get(record, "tranPurch:tranDate[0]"),
    };
  },
};
