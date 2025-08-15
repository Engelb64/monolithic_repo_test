import { Utils } from "@core/common";
import { Mocks } from "@core/test-utils";

export const ctx = Mocks.getMockContext({
  service: "master-funding-account-tests",
  useLogger: false,
  params: { IsUnitTest: true },
});

const testEvents = {
  Organizations: [
    {
      key: "f252fde2-fefd-413f-b12b-952ea5e55449",
      fiscalYearStartDate: "2017-01-01T16:00:00-08:00",
      name: "January Second1",
      ID: "f252fde2-fefd-413f-b12b-952ea5e55449",
      currencyCode: "USD",
      orgID: "f252fde2-fefd-413f-b12b-952ea5e55449",
      programID: null,
      stakeholderID: "januaf252d",
      kycAMLComplete: false,
      cardPrograms: [
        {
          comdataID: {
            customerID: "CG2C5",
            accountCode: "AG847",
          },
          bankSetup: {
            name: null,
            error: null,
            infoEntered: false,
            pennyTransfersVerified: false,
          },
          name: "Comdata Credit",
          active: true,
          ID: "AG847|CG2C5",
          issueCards: true,
          programID: "Comdata Credit",
        },
      ],
    },
    {
      key: "f252fde2-fefd-413f-b12b-952325e55449",
      fiscalYearStartDate: "2017-01-01T16:00:03-08:00",
      name: "November Rain",
      ID: "f252fde2-fefd-413f-b12b-952325e55449",
      currencyCode: "USD",
      orgID: "f252fde2-fefd-413f-b12b-952325e55449",
      programID: null,
      stakeholderID: null,
      kycAMLComplete: false,
      cardPrograms: [
        {
          name: "Center ID Debit",
          ID: "b67683ee-1e47-47bb-8475-ba6eebbea9f7",
          bankSetup: {
            name: null,
            error: null,
            infoEntered: false,
            pennyTransfersVerified: false,
          },
          active: false,
          programID: "0200",
          issueCards: false,
          stakeholderID: "nov2d",
          shippingAddress: {
            address: "321 Main Street",
            city: "Fargo",
            state: "TX",
            postalCode: "11111",
            country: "USA",
          },
        },
      ],
    },
  ],
};

//NOTE: This class is used to simulate responses from attached services.
export class LambdaRequest extends Mocks.ServiceRequest {
  // eslint-disable-next-line @typescript-eslint/require-await
  async send(): Promise<any> {
    this.ctx.logger.info(
      `Sending mock REST request to ${this.lambdaFunctionName} : ${this.resourcePath}`,
    );

    switch (this.resourcePath) {
      case "/v3.0":
        return [
          {
            nickname: "Bubba's Bank",
            routingNumber: "54984984984",
            ID: "goodBankAccountID",
            type: "checking",
            accountNumber: "3225056",
            autoDepositEnabled: false,
            error: null,
            verification: "microTransfersVerificationInProgress",
          },
          {
            nickname: "The Hongkong and Shanghai Banking Corporation",
            routingNumber: "54984984984",
            ID: "anotherBankAccountID",
            accountNumber: "3225056",
            type: "checking",
            autoDepositEnabled: false,
            error: null,
            verification: "microTransfersVerificationInProgress",
          },
        ];

      case "/v3.0/request":
        return { ResponseCode: "00", ResponseDesc: "Hello from i2c Mock." };

      case "/v3.0/{organizationID}":
        return testEvents.Organizations[0];

      case "/cardprograms":
        return [
          {
            ID: "0200",
            name: "Debit (active, issuing cards)",
            type: "debit",
            active: true,
            issueCards: true,
            startingNumbers: "601999020",
          },
          {
            ID: "DEBIT2",
            name: "Debit (active, not issuing cards)",
            type: "debit",
            active: true,
            issueCards: false,
            startingNumbers: "601999020",
          },
          {
            ID: "CREDIT1",
            name: "Credit",
            type: "credit",
            active: false,
            issueCards: true,
            startingNumbers: "601999020",
          },
        ];

      case "/cardprograms/mfa":
        return {
          ID: "0200",
          active: true,
          bank: "CBKC",
          issueCards: false,
          name: "Center ID Master Funding Account",
          startingNumbers: "601999020",
          type: "mfa",
        };
    }
    throw new Error("Mock API not implemented for " + this.resourcePath + ".");
  }
}

export function ProcessorGatewayRequest(options: any, done) {
  if (options.ctx) options.ctx.logger.info("(Request is mocked)");

  if (options.body.method) {
    // ProcessorGateway testing route
    const tableName = "i2c";
    const method = options.body.method.toUpperCase();
    const { path } = options.body as Record<string, string>;
    if (!path) {
      throw new Error(`Test options provided with no path in options.body: ${options.body}`);
    }

    //Using if-else-if blocks because switch is adding nasty side-effects.
    if (method === "GET" && path.startsWith("/processorgateway/bankaccount")) {
      const parts: string[] = path!.split("?");
      const [, queryString] = parts;
      const keyValuePairs = queryString!.split("&");
      const [, orgID] = keyValuePairs[0]!.split("=");
      const [, accountSrNo] = keyValuePairs[1]!.split("=");

      const kvs = Mocks.KeyValueStore.getInstance();
      const key = `bankaccount.${orgID}.${accountSrNo}`;

      kvs.getItems(tableName, key, (err, items) => {
        if (err) {
          return done(
            null,
            { httpVersion: "1.1", statusCode: 400, statusMessage: "Invalid Request" },
            {
              ResponseCode: "01",
              ResponseDesc: err,
            },
          );
        } else {
          const [bankInfo] = items;

          return done(
            null,
            { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
            {
              ResponseCode: "00",
              ResponseDesc: "This response is soooooo fake.",
              AccountNumber: bankInfo.AccountNumber,
              BankName: bankInfo.BankName,
              RoutingNumber: bankInfo.RoutingNumber,
              AccountType: bankInfo.AccountType,
            },
          );
        }
      });
    } else if (method === "POST" && path.startsWith("/processorgateway/bankaccount")) {
      const bankAccountReferenceID = Utils.newID();
      const masterFundingAccountReferenceID = Utils.newID();
      const key = `bankaccount.${options.body.orgID}.${bankAccountReferenceID}`;

      const kvs = Mocks.KeyValueStore.getInstance();
      kvs.addItem(tableName, key, options.body, () => {
        return done(
          null,
          { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
          {
            addCard: {
              ReferenceID: masterFundingAccountReferenceID,
            },
            createBankAccount: {
              AccountSrNo: bankAccountReferenceID,
            },
          },
        );
      });
    } else if (method === "POST" && path.startsWith("/processorgateway/verifybankaccount")) {
      return done(
        null,
        { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
        {
          ResponseCode: "00",
        },
      );
    } else if (method === "POST" && path.startsWith("/processorgateway/cards")) {
      return done(
        null,
        { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
        {
          ResponseCode: "00",
          ResponseDesc: "Status changed to B",
          Balance: "0.00",
          TransId: "F135961152",
          ARN: "abc125",
          CustomerId: "110000000005109646",
          Fee: "0.00",
          ReferenceID: "110510964645",
        },
      );
    } else if (method === "POST" && path === "/processorgateway/fundMFA") {
      return done(null, { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" }, null);
    } else if (method === "GET" && path.startsWith("/processorgateway/banktocardtransferlist")) {
      return done(
        null,
        { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
        {
          ResponseCode: "00",
          ResponseDesc: "i2cMock: Replying with mock transaction list",
          CustomerId: "316000000000000526",
          Balance: "0.00",
          TransId: "F169540",
          Fee: "1.00",
          SingleTransfers: {
            Transfer: [
              {
                TransferId: "55458555334",
                Amount: "10.00",
                TransferDate: "2018-08-15",
                Status: "I",
                TransferFrom: "5696565651651651",
                TransferTo: "8484 5454 8787 8721",
              },
            ],
          },
        },
      );
    } else if (method === "GET" && path.startsWith("/processorgateway/transactionhistory")) {
      return done(
        null,
        { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
        {
          Balance: 100000,
          Statement: {
            CurrentBalance: 100000,
            Transactions: {
              Transaction: [],
            },
          },
        },
      );
    } else {
      return done(`Endpoint ${path} not implemented.`);
    }
  } else {
    // i2c-proxy testing route
    if (options.body.API === "TransactionHistoryMultiAccounts") {
      return done(
        null,
        { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
        {
          ResponseCode: "00",
          ResponseDesc: "i2cUnitTest: Replying with mock multi accounts transaction list",
          CustomerId: "316000000000000526",
          Fee: "1.00",
          Balance: "500.00",
          Statement: {
            CurrentBalance: "500.00",
            Transactions: {
              Transaction: [
                {
                  CardProgramID: "cardProgramID",
                  CardReferenceID: "cardRefID",
                  TransferId: "55458555334",
                  Amount: "10.00",
                  TransDate: "2018-08-15",
                  AvailableBalance: "500.00",
                  RemainingBalance: "500.00",
                },
                {
                  CardProgramID: "cardProgramID",
                  CardReferenceID: "cardRefID",
                  TransferId: "55458555335",
                  Amount: "10.00",
                  TransDate: "2018-08-13",
                  AvailableBalance: "510.00",
                  RemainingBalance: "510.00",
                },
              ],
            },
          },
        },
      );
    } else if (options.body.API === "B2CTransfer") {
      return done(
        null,
        { httpVersion: "1.1", statusCode: 200, statusMessage: "OK" },
        {
          ResponseCode: "00",
          ResponseDesc: "i2cUnitTest: Replying to B2CTransfer",
          CustomerId: "316000000000000526",
          ReferenceID: "mfa-account-ref-id",
          TransferId: "B2CTransferID",
          Balance: "1234.56",
          TransId: "transactionID",
          Fee: "1.00",
        },
      );
    }
  }
}
