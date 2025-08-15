import { describe, expect, it } from "vitest";

import { type IExpenseSummary } from "@core/center-sdk";
import { Utils } from "@core/common";

import {
  acceptorId,
  authorizationMerchant,
  callAPI,
  Cards,
  mockCtx as ctx,
  EventBus,
  Expenses,
  settlementMerchant,
  setup,
} from "./setup-unit-tests";

describe("Comdata transaction matching", { timeout: 60000 }, () => {
  setup();

  // const comdata2i2c = (t) => {
  // 	Transactions.notificationEventId++;
  // 	const amount = -(t.postedAmount | t.preAuthAmount);
  // 	return {
  // 		Transaction: {
  // 			NotificationEventId: Transactions.notificationEventId.toString(),
  // 			//TransactionId: string,
  // 			MessageType: t.transactionType == 'Authorized' ? '0100' : '0200',
  // 			Date: t.postedDate || t.transactionDate,
  // 			Time: t.postedTime || t.transactionTime,
  // 			Additional: {
  // 				Data1: t.misc1,
  // 				Data2: t.mist2,
  // 			},
  // 			CardAcceptor: {
  // 				NameAndLocation: t.acceptLocation,
  // 				MerchantCity: t.merchantCity,
  // 				MerchantState: t.merchantState,
  // 				MerchantZipCode: t.merchantZip,
  // 				MCC: t.merchantCategoryCode,
  // 				//DeviceType: string,
  // 			},
  // 			TransactionId: `${t.cardToken}|${t.idMatchNumber}|${t.approvalCode}|${t.transactionType}|${t.reversalFlag}|${t.transactionDate}|${t.transactionTime}|${amount}`,
  // 			TransactionType: '00',
  // 			RequestedAmount: -(t.preAuthAmount),
  // 			TransactionAmount: amount,
  // 			TransactionResponseCode: '00',
  // 			InterchangeFee: t.surcharge,
  // 			PANEntryMode: t.posEModeDesc,
  // 			AuthorizationCode: t.approvalCode,
  // 			NetworkId: 'Comdata',
  // 			TransferID: t.idMatchNumber,
  // 		},
  // 		Card: {
  // 			CardNo: t.cardNumber,
  // 			CardProgramID: `${t.accountCode}|${t.customerId}`,
  // 			CardReferenceID: t.cardToken,
  // 			CustomerId: t.customerId,
  // 			LastName: t.cardholderName,
  // 		},
  // 	};
  // };
  it("First authorized transaction should create an Expense", async () => {
    const comdataNotification = {
      accountCode: "VC501",
      customerId: "CEN1D",
      customerName: "CENTER ID",
      corporateCode: null,
      transactionDate: "2019-12-03",
      transactionTime: "09:04:55",
      postedDate: null,
      postedTime: null,
      transactionType: "Authorized",
      cardNumber: "556735XXXXXX9856",
      cardholderName: "TEST TEST",
      cardExpireDate: "0623",
      declineCode: "0",
      declineMessage: null,
      correctiveAction: null,
      promptedId: null,
      mccGroup: "30003",
      mccNumber: "3501",
      mccDescription: "HOLIDAY INNS",
      merchantName: null,
      merchantAddress: null,
      merchantCity: null,
      merchantState: null,
      merchantZip: null,
      acceptLocation: "Holiday Inns           New York      NY",
      preAuthAmount: 21500,
      approvalCode: 124846,
      reversalFlag: "N",
      cardToken: "222U24J3X7",
      surcharge: 0,
      posEModeDesc: "ECOMMERCE",
      idMatchNumber: "04C7HR8Y7Z",
      employeeNumber: "12345678",
    };

    const { cardToken } = comdataNotification;
    const { idMatchNumber, preAuthAmount, mccNumber, transactionDate, transactionTime } =
      comdataNotification;
    const card = {
      ID: Utils.newID(),
      cardReferenceID: cardToken,
      orgID: ctx.user.orgID,
      cardholderID: ctx.user.ID,
      last4: "7231",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "credit",
      statusCode: "Open",
      limit: 500,
    };
    Cards.allCards.push(card);

    //await SNS.sendWebhookMessage(api, comdata2i2c(comdataNotification));
    await EventBus.receiveAuthorization({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amount: preAuthAmount,
      spenderUserID: ctx.user.ID,
      cardReferenceID: comdataNotification.cardToken,
      transferID: idMatchNumber,
    });

    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

    const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

    expect(expenses.length).to.equal(1);
    expect(expenses[0].amount).to.equal(21500);
  });

  it("Second Authorized transaction should adjust an Expense", async () => {
    const comdataNotification = {
      accountCode: "VC501",
      customerId: "CEN1D",
      customerName: "CENTER ID",
      corporateCode: null,
      transactionDate: "2019-12-03",
      transactionTime: "09:05:54",
      postedDate: null,
      postedTime: null,
      transactionType: "Authorized",
      cardNumber: "556735XXXXXX9856",
      cardholderName: "TEST TEST",
      cardExpireDate: "0623",
      declineCode: "0",
      declineMessage: null,
      correctiveAction: null,
      promptedId: null,
      mccGroup: "30003",
      mccNumber: "3501",
      mccDescription: "HOLIDAY INNS",
      merchantName: null,
      merchantAddress: null,
      merchantCity: null,
      merchantState: null,
      merchantZip: null,
      acceptLocation: "Holiday Inns           New York      NY",
      preAuthAmount: 7835,
      approvalCode: 124847,
      reversalFlag: "N",
      cardToken: "222U24J3X7",
      surcharge: 0,
      posEModeDesc: "ECOMMERCE",
      idMatchNumber: "04C7HR8Y7Z",
      employeeNumber: "12345678",
    };

    const { idMatchNumber, cardToken, preAuthAmount, mccNumber, transactionDate, transactionTime } =
      comdataNotification;

    await EventBus.receiveAuthorization({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amount: preAuthAmount,
      spenderUserID: ctx.user.ID,
      cardReferenceID: cardToken,
      transferID: idMatchNumber,
    });

    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

    const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

    expect(expenses.length).to.equal(1);
    expect(expenses[0].amount).to.equal(29335);
  });

  it("Settle of settled transaction should settle an Expense", async () => {
    const comdataNotification = {
      accountCode: "VC501",
      customerId: "CEN1D",
      customerName: "CENTER ID",
      corporateCode: null,
      transactionDate: "2019-12-03",
      transactionTime: "09:20:45",
      postedDate: "2019-12-03",
      postedTime: "09:20:45",
      transactionType: "Posted",
      cardNumber: "556735XXXXXX9856",
      cardholderName: "TEST TEST",
      cardExpireDate: "0623",
      declineCode: "0",
      declineMessage: null,
      correctiveAction: null,
      promptedId: null,
      mccGroup: "30003",
      mccNumber: "3501",
      mccDescription: "HOLIDAY INNS",
      merchantName: "HOLIDAY INNS",
      merchantAddress: "1234 MAIN STREET",
      merchantCity: "NEW YORK",
      merchantState: "NY",
      merchantZip: "90210",
      acceptLocation: "Holiday Inns           New York      NY",
      preAuthAmount: 29335,
      postedAmount: 29335,
      approvalCode: 124846,
      reversalFlag: "N",
      cardToken: "222U24J3X7",
      surcharge: 0,
      posEModeDesc: "UNKNOWN",
      idMatchNumber: "04C7HR8Y7Z",
      employeeNumber: "12345678",
      VINNumber: null,
      POSFirstName: null,
      POSLastName: null,
      merchantAddress2: null,
      misc1: null,
      misc2: null,
      transactionFees: 0,
      vehicleNumber: null,
    };

    const {
      idMatchNumber,
      cardToken,
      approvalCode,
      preAuthAmount,
      mccNumber,
      transactionDate,
      transactionTime,
    } = comdataNotification;

    await EventBus.receiveSettlement({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amountInPennies: preAuthAmount,
      spenderUserID: ctx.user.ID,
      transactionID: approvalCode,
      cardReferenceID: cardToken,
      transferID: idMatchNumber,
    });

    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

    const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

    expect(expenses.length).to.equal(1);
    expect(expenses[0].amount).to.equal(29335);
    expect(expenses[0].isTransactionSettled).to.equal(true);
  });

  it("Duplicate settle of transaction should not create an Expense", async () => {
    const comdataNotification = {
      accountCode: "VC501",
      customerId: "CEN1D",
      customerName: "CENTER ID",
      corporateCode: null,
      transactionDate: "2019-12-03",
      transactionTime: "09:20:45",
      postedDate: "2019-12-03",
      postedTime: "09:20:45",
      transactionType: "Posted",
      cardNumber: "556735XXXXXX9856",
      cardholderName: "TEST TEST",
      cardExpireDate: "0623",
      declineCode: "0",
      declineMessage: null,
      correctiveAction: null,
      promptedId: null,
      mccGroup: "30003",
      mccNumber: "3501",
      mccDescription: "HOLIDAY INNS",
      merchantName: "HOLIDAY INNS",
      merchantAddress: "1234 MAIN STREET",
      merchantCity: "NEW YORK",
      merchantState: "NY",
      merchantZip: "90210",
      acceptLocation: "Holiday Inns           New York      NY",
      preAuthAmount: 29335,
      postedAmount: 29335,
      approvalCode: 124846,
      reversalFlag: "N",
      cardToken: "222U24J3X7",
      surcharge: 0,
      posEModeDesc: "UNKNOWN",
      idMatchNumber: "04C7HR8Y7Z",
      employeeNumber: "12345678",
      VINNumber: null,
      POSFirstName: null,
      POSLastName: null,
      merchantAddress2: null,
      misc1: null,
      misc2: null,
      transactionFees: 0,
      vehicleNumber: null,
    };

    const {
      idMatchNumber,
      cardToken,
      approvalCode,
      preAuthAmount,
      mccNumber,
      transactionTime,
      transactionDate,
    } = comdataNotification;

    await EventBus.receiveSettlement({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amountInPennies: preAuthAmount,
      spenderUserID: ctx.user.ID,
      transactionID: approvalCode,
      cardReferenceID: cardToken,
      transferID: idMatchNumber,
    });

    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

    const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

    expect(expenses.length).to.equal(1);
    expect(expenses[0].amount).to.equal(29335);
    expect(expenses[0].isTransactionSettled).to.equal(true);
  });

  it("Settle of second auth transaction should create an Expense", async () => {
    const comdataNotification = {
      accountCode: "VC501",
      customerId: "CEN1D",
      customerName: "CENTER ID",
      corporateCode: null,
      transactionDate: "2019-12-03",
      transactionTime: "09:20:45",
      postedDate: "2019-12-03",
      postedTime: "09:20:45",
      transactionType: "Posted",
      cardNumber: "556735XXXXXX9856",
      cardholderName: "TEST TEST",
      cardExpireDate: "0623",
      declineCode: "0",
      declineMessage: null,
      correctiveAction: null,
      promptedId: null,
      mccGroup: "30003",
      mccNumber: "3501",
      mccDescription: "HOLIDAY INNS",
      merchantName: "HOLIDAY INNS",
      merchantAddress: "1234 MAIN STREET",
      merchantCity: "NEW YORK",
      merchantState: "NY",
      merchantZip: "90210",
      acceptLocation: "Holiday Inns           New York      NY",
      preAuthAmount: 29335,
      postedAmount: 29335,
      approvalCode: 124847,
      reversalFlag: "N",
      cardToken: "222U24J3X7",
      surcharge: 0,
      posEModeDesc: "UNKNOWN",
      idMatchNumber: "04C7HR8Y7Z",
      employeeNumber: "12345678",
      VINNumber: null,
      POSFirstName: null,
      POSLastName: null,
      merchantAddress2: null,
      misc1: null,
      misc2: null,
      transactionFees: 0,
      vehicleNumber: null,
    };

    const {
      idMatchNumber,
      transactionDate,
      transactionTime,
      mccNumber,
      preAuthAmount,
      approvalCode,
      cardToken,
    } = comdataNotification;

    await EventBus.receiveSettlement({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amountInPennies: preAuthAmount,
      spenderUserID: ctx.user.ID,
      transactionID: approvalCode,
      cardReferenceID: cardToken,
      transferID: idMatchNumber,
    });

    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

    const expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

    expect(expenses.length).to.equal(2);
    expect(expenses[0].isTransactionSettled).to.equal(true);
    expect(expenses[1].isTransactionSettled).to.equal(true);
  });

  /**
   * travel-related level2Data is now handled via TravelDataEnrichment not Level2DataEnrichment,
   * so we should expect level2 airfare data to be ignored if it comes in via that event stream.
   */
  it("Should NOT inject level2 airfare data", async () => {
    const comdataNotification = {
      accountCode: "VC501",
      customerId: "CEN1D",
      customerName: "CENTER ID",
      corporateCode: null,
      transactionDate: "2019-12-03",
      transactionTime: "09:20:45",
      postedDate: "2019-12-03",
      postedTime: "09:20:45",
      transactionType: "Authorized",
      cardNumber: "556735XXXXXX9856",
      cardholderName: "TEST TEST",
      cardExpireDate: "0623",
      declineCode: "0",
      declineMessage: null,
      correctiveAction: null,
      promptedId: null,
      mccGroup: "30003",
      mccNumber: "3501",
      mccDescription: "Flyin' High",
      merchantName: "United Airlines",
      merchantAddress: "Air Temple",
      merchantCity: "NEW YORK",
      merchantState: "NY",
      merchantZip: "90210",
      acceptLocation: "United Airlines",
      preAuthAmount: 29335,
      postedAmount: 29335,
      approvalCode: 124846,
      reversalFlag: "N",
      cardToken: "333U24J3X7",
      surcharge: 0,
      posEModeDesc: "UNKNOWN",
      idMatchNumber: "22C7HR8Y7Z",
      employeeNumber: "12345678",
      VINNumber: null,
      POSFirstName: null,
      POSLastName: null,
      merchantAddress2: null,
      misc1: null,
      misc2: null,
      transactionFees: 0,
      vehicleNumber: null,
    };

    const { cardToken } = comdataNotification;
    const { idMatchNumber, transactionDate, transactionTime, mccNumber, preAuthAmount } =
      comdataNotification;
    const card = {
      ID: Utils.newID(),
      cardReferenceID: cardToken,
      orgID: ctx.user.orgID,
      cardholderID: ctx.user.ID,
      last4: "7231",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "credit",
      statusCode: "Open",
      limit: 500,
    };
    Cards.allCards.push(card);

    await EventBus.receiveAuthorization({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amount: preAuthAmount,
      spenderUserID: ctx.user.ID,
      cardReferenceID: comdataNotification.cardToken,
      transferID: idMatchNumber,
    });

    let response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
    let expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);
    expect(expenses.length).to.equal(1);

    const level2Data: IExpenseSummary = {
      ID: expenses[0].ID,
      orgID: expenses[0].orgID,
      cardToken: "222U24J3X7",
      last4: "9856",
      controlNumber: 1234,
      idMatchNumber,
      internalTransactionNumber: "T1234",
      approvalCode: 124846,
      transactionDateTime: "2019-12-03 09:20:45",
      postedDateTime: "2019-12-03 09:20:45",
      type: "Debit",
      product: [],
      level2Data: {
        airfare: [
          {
            // this content just needs to validate by type; the values
            // are meaningless because the purpose of this test is that
            // they will be ignored.
            passengerName: "passenger name",
            ticketNumber: "ticket number",
            customerCode: "customer code",
            finalDestinationCity: "Fake City",
            flightLegs: [],
            issuingCarrier: "issuing carrier",
            issueDate: "2019-12-03 09:20:45",
            travelAgencyCode: "code",
            travelAgencyName: "travel agency",
            totalFare: 1,
            totalFees: 1,
            totalTaxes: 1,
          },
        ],
      },
    };

    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);

    response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
    expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);
    expect(expenses.length).to.equal(1);

    // There shouldn't be any airfare on level2Data or travel (since that would be added by a handler we didn't exercise in this test)
    expect(expenses[0].customFields?.level2Data?.airfare).to.not.exist;
    expect(expenses[0].customFields?.travel?.booking?.airfare).to.not.exist;
  });

  it("Should inject and enrich ForEx data", async () => {
    const idMatchNumber = "04C7HR8Y7Z";
    let response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
    let expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);
    expect(expenses.length).to.equal(2);

    const level2Data: IExpenseSummary = {
      ID: expenses[0].ID,
      orgID: expenses[0].orgID,
      cardToken: "222U24J3X7",
      last4: "9856",
      controlNumber: 1234,
      idMatchNumber,
      internalTransactionNumber: "T1234",
      approvalCode: 124846,
      transactionDateTime: "2019-12-03 09:20:45",
      postedDateTime: "2019-12-03 09:20:45",
      type: "Debit",
      product: [],
      level2Data: {
        forex: [
          {
            foreignCurrencyCode: "CAD",
            billingCurrencyCode: "USD",
            crossBorderFee: 335,
            exchangeRate: 0.75,
            foreignAmount: 22001,
            postedAmount: 29335,
          },
        ],
      },
    };

    // @ts-expect-error TS2345
    await EventBus.receiveLevel2DataMatchedEvent(level2Data.orgID, level2Data);

    response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
    expenses = response.body.items.filter((e) => e.transactionID == level2Data.idMatchNumber);
    // @ts-expect-error TS18048
    const forexData = level2Data.level2Data.forex[0]!;

    expect(expenses.length).to.equal(2);
    expect(
      expenses[0].fields?.forex?.originatingCurrency?.name,
      "originatingCurrency.name",
    ).to.equal(forexData.foreignCurrencyCode);

    const { body: expense } = await Expenses.getByID(expenses[0].ID, 200);
    expect(expense.fields?.forex?.exchangeRate, "exchangeRate").to.equal(forexData.exchangeRate);
    expect(
      expense.fields?.forex?.originatingCurrency?.amountRaw,
      "originatingCurrency.amountRaw",
    ).to.equal(forexData.foreignAmount);
    expect(expense.fields?.forex?.originatingCurrency?.name, "originatingCurrency.name").to.equal(
      forexData.foreignCurrencyCode,
    );
    expect(
      expense.fields?.forex?.originatingCurrency?.symbol,
      "originatingCurrency.symbol",
    ).to.equal("CA$");
    expect(expense.fields?.forex?.billingCurrency?.name, "billingCurrency.name").to.equal(
      forexData.billingCurrencyCode,
    );
    expect(expense.fields?.forex?.billingCurrency?.symbol, "billingCurrency.symbol").to.equal("$");
    expect(expense.fields?.forex?.billingCurrency?.amountRaw, "billingCurrency.amountRaw").to.equal(
      forexData.postedAmount - forexData.crossBorderFee,
    );
    expect(
      expense.fields?.forex?.billingCurrency?.amountTotal,
      "billingCurrency.amountTotal",
    ).to.equal(forexData.postedAmount);
    expect(
      expense.fields?.forex?.billingCurrency?.crossBorderFee,
      "billingCurrency.crossBorderFee",
    ).to.equal(forexData.crossBorderFee);
  });

  it("Should update merchantData in expense after the settle", async () => {
    const comdataNotification = {
      transactionDate: "2019-12-03",
      transactionTime: "09:04:55",
      mccNumber: "3501",
      preAuthAmount: 21600,
      cardToken: "222U24J3X7",
      idMatchNumber: "04C7HR8Y7A",
      approvalCode: 124849,
    };

    const { cardToken } = comdataNotification;
    const {
      idMatchNumber,
      mccNumber,
      approvalCode,
      preAuthAmount,
      transactionDate,
      transactionTime,
    } = comdataNotification;
    const card = {
      ID: Utils.newID(),
      cardReferenceID: cardToken,
      orgID: ctx.user.orgID,
      cardholderID: ctx.user.ID,
      last4: "7231",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "credit",
      statusCode: "Open",
      limit: 500,
    };
    Cards.allCards.push(card);

    //await SNS.sendWebhookMessage(api, comdata2i2c(comdataNotification));
    await EventBus.receiveAuthorization({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amount: preAuthAmount,
      spenderUserID: ctx.user.ID,
      cardReferenceID: comdataNotification.cardToken,
      transferID: idMatchNumber,
    });

    const authorizationTransactionMerchant = authorizationMerchant(mccNumber);

    let response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

    let expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);

    expect(expenses.length).to.equal(1);
    expect(expenses[0].merchantData.name, "auth transaction merchant name should match").to.equal(
      authorizationTransactionMerchant.name,
    );
    expect(
      expenses[0].merchantData.location,
      "auth transaction merchant location should match",
    ).to.equal(authorizationTransactionMerchant.location);
    expect(expenses[0].merchantData.code, "auth transaction merchant code should match").to.equal(
      acceptorId,
    );
    expect(
      expenses[0].merchantData.addressLine1,
      "auth transaction merchant addressLine1 should match",
    ).to.equal(authorizationTransactionMerchant.address.addressLine1);
    // expect(expenses[0].merchantData.addressLine1, "auth transaction merchant addressLine2 should match").to.equal(authorizationTransactionMerchant.address.addressLine2);
    expect(expenses[0].merchantData.city, "auth transaction merchant city should match").to.equal(
      authorizationTransactionMerchant.address.city,
    );
    expect(expenses[0].merchantData.state, "auth transaction merchant state should match").to.equal(
      authorizationTransactionMerchant.address.state,
    );
    expect(expenses[0].merchantData.zip, "auth transaction merchant zip should match").to.equal(
      authorizationTransactionMerchant.address.zip,
    );

    await EventBus.receiveSettlement({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amountInPennies: preAuthAmount,
      spenderUserID: ctx.user.ID,
      transactionID: approvalCode,
      cardReferenceID: comdataNotification.cardToken,
      transferID: idMatchNumber,
    });

    const settlementTransactionMerchant = settlementMerchant(mccNumber);

    response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
    expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);
    expect(expenses.length).to.equal(1);
    expect(
      expenses[0].merchantData.name,
      "settled transaction merchant name should match",
    ).to.equal(settlementTransactionMerchant.name);
    expect(
      expenses[0].merchantData.location,
      "settled transaction merchant location should match",
    ).to.equal(settlementTransactionMerchant.location);
    expect(
      expenses[0].merchantData.code,
      "settled transaction merchant code should match",
    ).to.equal(acceptorId);
    expect(
      expenses[0].merchantData.addressLine1,
      "settled transaction merchant addressLine1 should match",
    ).to.equal(settlementTransactionMerchant.address.addressLine1);
    // expect(expenses[0].merchantData.addressLine1, "settled transaction merchant addressLine2 should match").to.equal(settlementTransactionMerchant.address.addressLine2);
    expect(
      expenses[0].merchantData.city,
      "settled transaction merchant city should match",
    ).to.equal(settlementTransactionMerchant.address.city);
    expect(
      expenses[0].merchantData.state,
      "settled transaction merchant state should match",
    ).to.equal(settlementTransactionMerchant.address.state);
    expect(expenses[0].merchantData.zip, "settled transaction merchant zip should match").to.equal(
      settlementTransactionMerchant.address.zip,
    );
  });

  it("Card Presence should be depense of deviceType", async () => {
    let comdataNotification = {
      transactionDate: "2019-12-03",
      transactionTime: "09:04:55",
      mccNumber: "3501",
      preAuthAmount: 21600,
      cardToken: "222U24J3X7",
      idMatchNumber: "04C7HR8Y7B",
      approvalCode: 124849,
      deviceType: 90,
    };

    const {
      cardToken,
      idMatchNumber,
      deviceType,
      preAuthAmount,
      mccNumber,
      transactionDate,
      transactionTime,
    } = comdataNotification;
    const card = {
      ID: Utils.newID(),
      cardReferenceID: cardToken,
      orgID: ctx.user.orgID,
      cardholderID: ctx.user.ID,
      last4: "7231",
      cardProgramInstanceID: "52db9621-3cb1-46e3-a4f4-d0de31bb8193",
      type: "credit",
      statusCode: "Open",
      limit: 500,
    };
    Cards.allCards.push(card);

    //await SNS.sendWebhookMessage(api, comdata2i2c(comdataNotification));
    await EventBus.receiveAuthorization({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amount: preAuthAmount,
      spenderUserID: ctx.user.ID,
      cardReferenceID: cardToken,
      transferID: idMatchNumber,
    });

    let response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });

    let expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);
    // by default deviceType is 81
    expect(expenses[0].transactionData.cardPresence).to.equal("Card not Present");

    comdataNotification = {
      transactionDate: "2019-12-03",
      transactionTime: "09:04:55",
      mccNumber: "3501",
      preAuthAmount: 21700,
      cardToken: "222U24J3X7",
      idMatchNumber: "04C7HR8Y7C",
      approvalCode: 124849,
      deviceType: 90,
    };

    await EventBus.receiveAuthorization({
      dateTime: `${transactionDate}T${transactionTime}`,
      mcc: mccNumber,
      amount: preAuthAmount,
      spenderUserID: ctx.user.ID,
      cardReferenceID: cardToken,
      transferID: idMatchNumber,
      deviceType,
    });

    response = await callAPI({ httpMethod: "GET", url: "/v3.0/me" });
    expenses = response.body.items.filter((e) => e.transactionID == idMatchNumber);
    expect(expenses.length).to.equal(1);
    expect(expenses[0].transactionData.cardPresence).to.equal("Card Present");
  });
});
