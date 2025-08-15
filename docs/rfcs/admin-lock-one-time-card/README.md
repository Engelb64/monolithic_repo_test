# Admin Lock and One Time Virtual Cards

## UI Elements and Enhancements

New UI Components for ui library:

- Switch
- Checkbox
- Radio Button
- Side Panel with option of steps and action buttons

### Center Design Library

Shared UI Components for one-time virtual cards and admin lock:

- Update Lock card modal
- Update Unlock card
- Update Close card
- Update Card layout
- New card flow with Admin lock option
  - Select a Card type
  - Details
    - Customize the card name toggle (for user details) (used also in Issuing Card for New User)
    - CardHolder
    - Card Limit (used also in Issuing Card for New User)
    - Admin lock toggle (only for admin lock)
  - Review
    - Type of card with name
    - Card limit and frequency
    - Shipping method only for physical card
      - if Priority Shipping add details
    - Admin lock if it was selected previously

### One Time Virtual Cards:

- Issuing Card for New User
  - add New Card flow from Users table
  - Update Create User page - Issue user a card section
    - Add new card types and description
    - Customize card name component
    - Card Limit Component
    - change toggle to use the new toggle
- Issuing card for current User
  - add New card flow to New card button
- User’s card summary
  - Update cards to have one time Virtual cards
  - Add Lock and close card action button instead of edit button or unlock card button
  - Add Action button ‘Adjust limit’ and menu dropdown
    - connect modals to action buttons
  - When card used for OTVC:
    - add opacity to card
    - disable action buttons
    - add messaging
- Manage Cards page
  - Update card type dropdown to add the One-time virtual card
  - Update checkbox with new checkbox from library
  - Update options for each card dropdown ‘Close card’ in red
- Guest issuance
  - Note: The requesting of one time card type is out of scope for arrangers/managers, but they should still be able to view issued one-time cards for guests they manage

### Administrative Card Lock

Admin/cards page:

- Update dots menu
  - close card option color
  - add «Edit card control»
- Badges
  - Add admin lock badge
  - Allow to display 2 badges if card is locked + not activated
- Update card icons
- Update unlock card dialog
- Update lock card dialog
- Update success notification
- Bulk lock
  - Update lock/unlock dialogs
  - Update action buttons colors
  - Update success notification
- Update «new card» button
- Sidepanel
  - Create panel
  - Add stepper
  - Card type step
  - Details step
  - Review step

Admin/cards/details page:

- Update cards design
- Sections
  - Update card info section
  - Update card controls section
  - Update cardholder details section
  - Update actions
- Update lock card dialog
- Update dots menu
  - Add edit lock option

Spend/Cards page:

- Redesign card list
- Update «Copied to clipboard» notification
- Disable show card number when card locked
- Change buttons color
- Add admin lock info banner & disable actions when card is «admin locked»

Travel/Guests Page:

- Update «New guest» button color
- Change «Request card» button to «New card» button
- Update card list items design
- Update lock/unlock dialogs (The same dialogs from the pages mentioned above should be used.)

Admin/Users Page:

- Update «New card» button color
- Update card list items design (This may have already been done in one of the tasks above, need to make sure that we are using same components)
- Update lock/unlock dialogs (The same dialogs from the pages mentioned above should be used.)

Cards Admin Lock Status

Introduction
We are introducing a new card state in our application called Admin Lock. Only Administrators (FM) can perform the actions of admin lock and admin unlock.
Current Status Codes
Our system currently supports the following status codes:

```javascript
export enum CardStatusCodes {
    IssuedInactive = "Awaiting activation",
    Open = "Active",
    Lost = "Lost",
    Stolen = "Stolen",
    NoWithdrawals = "Active",
    Closed = "Closed",
    LostCardNotCaptured = "Lost",
    StolenCardNotCaptured = "Stolen",
    Inactive = "Locked",
    Reissued = "Awaiting activation",
    FraudBlocked = "Blocked",
}
```

Current Status Mapping to Comdata API
Our current implementation maps these statuses to the Comdata API as follows:

```javascript
const CardStatusMap = {
  [CardStatus.IssuedInactive]: "B",
  [CardStatus.Open]: "A",
  [CardStatus.Lost]: "L",
  [CardStatus.Stolen]: "S",
  [CardStatus.NoWithdrawals]: "B",
  [CardStatus.Closed]: "X",
  [CardStatus.LostCardNotCaptured]: "L",
  [CardStatus.StolenCardNotCaptured]: "S",
  [CardStatus.Inactive]: "B",
  [CardStatus.Reissued]: null,
  [CardStatus.FraudBlocked]: "B",
};
```

Currently, when we lock a spender’s card, we set the status to "Inactive" in our system and send status "B" to Comdata, based on the mapping [CardStatus.Inactive]: "B". For the admin lock state, we will also send "B" to the Comdata API, but we need a way to differentiate it from a regular spender’s lock.

Introducing lockInfo Object and isActive Property
To support the new admin lock state, we need to update our card entity schema by introducing a new lockInfo object to the card, which will store the property isAdminLocked: boolean.

We do not want to add a new status to our system because it could disrupt existing backend, UI, and mobile functionalities.

Since the admin lock state shares the same status in Comdata as the spender’s lock, there is no need to add a new status. However, we still need to differentiate between admin lock and spender lock, which is why we need the lockInfo object with isAdminLocked inside. This will help us handle it properly on both the UI and backend.

In the future, the lockInfo object can also store scheduling information for locking cards in new features.

#### isActive Property

Besides adding lockInfo, we also need to introduce a new boolean property isActive. This property is essential for several reasons:

- To show the status and activation state of the card on the UI.
- To understand if a card is active or not, beyond just its status.

The isActive property should be stored in the root card object instead of lockInfo because it will be useful for future requests, even if the card is not activated.
Examples of Card Entity for Different Statuses
Current Card Schema for Inactive Card

```json
{
  "cardReferenceID": "********",
  "balance": 100000,
  "balanceLastSyncedAt": "2024-07-10T08:04:29.164Z",
  "cardFormat": "physical",
  "cardholderID": "*****88",
  "cardProgramInstanceID": "***|****",
  "comdataID": {
    "accountCode": "**88",
    "customerID": "***"
  },
  "expirationYYMM": "2712",
  "firstName": "User",
  "hasCustomCardName": false,
  "ID": "*****",
  "last4": "0000",
  "lastName": "lastName",
  "limit": 100000,
  "orgID": "*******",
  "statusCode": "IssuedInactive",
  "timeStamp": "2023-12-04T18:51:34.688Z",
  "type": "credit"
}
```

Proposed Schema for Inactive Card with isActive Flag

```json
{
  "cardReferenceID": "********",
  "balance": 100000,
  "balanceLastSyncedAt": "2024-07-10T08:04:29.164Z",
  "cardFormat": "physical",
  "cardholderID": "*****88",
  "cardProgramInstanceID": "***|****",
  "comdataID": {
    "accountCode": "**88",
    "customerID": "***"
  },
  "expirationYYMM": "2712",
  "firstName": "User",
  "hasCustomCardName": false,
  "ID": "*****",
  "last4": "0000",
  "lastName": "lastName",
  "limit": 100000,
  "orgID": "*******",
  "statusCode": "IssuedInactive",
  "isActive": false,
  "timeStamp": "2023-12-04T18:51:34.688Z",
  "type": "credit"
}
```

Proposed Schema for Inactive Admin Lock Card with isActive Flag and lockInfo

```json
{
  "cardReferenceID": "********",
  "balance": 100000,
  "balanceLastSyncedAt": "2024-07-10T08:04:29.164Z",
  "cardFormat": "physical",
  "cardholderID": "*****88",
  "cardProgramInstanceID": "***|****",
  "comdataID": {
    "accountCode": "**88",
    "customerID": "***"
  },
  "expirationYYMM": "2712",
  "firstName": "User",
  "hasCustomCardName": false,
  "ID": "*****",
  "last4": "0000",
  "lastName": "lastName",
  "limit": 100000,
  "orgID": "*******",
  "statusCode": "Inactive",
  "isActive": false,
  "lockinfo": {
    "isAdminLocked": true
  },
  "timeStamp": "2023-12-04T18:51:34.688Z",
  "type": "credit"
}
```

### Admin Unlock Process

The isActive and lockInfo properties will help us determine the correct status for the card upon unlock. Currently, our system can only lock cards that are in the "Open" status and unlock only if the card has the "Inactive" status. With the new requirement, we need to support new combinations.
Here’s how we can determine the correct state:

1. If a card has isActive: false and lockInfo.isAdminLocked: true, then upon unlock, we should set the status to IssuedInactive (not open because the card is inactive).
2. If a card has isActive: true and lockInfo.isAdminLocked: true, then upon unlock, we should set the status to Open.

#### Endpoints to be Updated

**updateCardStatus function**

In this function we save in card database new status, need to update it to set correct isActive and lockInfo properties. This function is used by /v3.0/{cardID}/status endpoint.

`PUT /v3.0/{cardID}/status`

To avoid adding a script for setting the isActive property for all cards, we can update the logic inside this API handler to set the correct isActive flag. For admin locked cards, we can add a condition to set isActive: false if the old card status is IssuedInactive and the new status is AdminLocked. Similarly, if the card status becomes Open, set isActive: true.

For existing cards without the isActive status, if we try to lock a card and find that isActive is undefined, we should set it based on the previous status. For example, if we update a card with IssuedInactive status and isActive: undefined, we should set isActive: false because IssuedInactive means the card is inactive.

`POST /v3.0/{cardID}/activation`

This endpoint activates a card and sets its status to Open. We need to update it to also set the isActive flag to true. With the new requirement, it's possible to activate an admin locked card. In this case, we shouldn’t change the card status from Inactive to Open, but we need to set the isActive flag to true .

`POST /v3.0/{cardID}/replacement`

In this endpoint, we order a replacement card, and the new card will return with the status IssuedInactive. We need to update the endpoint to set the isActive flag to false.

We also need to update the addCardToDatabase function, which represents the initial state of an inactive card. We need to add isActive: false here.
New Record Example

```javascript
    const record: Record<string, unknown> = {
    cardReferenceID: cardInfo.cardReferenceID,
    timeStamp: new Date().toISOString(),
    ID: cardInfo.ID,
    orgID,
    cardholderID: userID,
    last4: cardInfo.last4,
    statusCode: CardStatus.IssuedInactive,
    isActive: false,
    cardProgramInstanceID: programInstance.ID,
    type: cardInfo.type,
    limit: cardInfo.limit,
    balance: cardInfo.limit,
    balanceLastSyncedAt: Time.now(),
    comdataID: cardInfo.comdataID,
    isProvisioning: "Y
```

Examples of Card Changes on Lock/Unlock Actions

Open => Spender Lock

`{ isActive: true, statusCode: "Open" }` => `{ isActive: true, lockInfo: { isAdminLocked: false }, statusCode: "Inactive" }`

Open => Admin Lock

`{ isActive: true, statusCode: "Open" }` => `{ isActive: true, lockInfo: { isAdminLocked: true }, statusCode: "Inactive" }`

Spender Lock (Open) => Unlock

`{ isActive: true, statusCode: "Inactive", lockInfo: { isAdminLocked: false } }` => `{ isActive: true, statusCode: "Open" }`

Spender Lock (Open) => Admin Lock

`{ isActive: true, statusCode: "Inactive", lockInfo: { isAdminLocked: false } }` => `{ isActive: true, statusCode: "Inactive", lockInfo: { isAdminLocked: true } }`

Not Activated => Spender Lock

`{ isActive: false, statusCode: "IssuedInactive" }` => `{ isActive: false, lockInfo: { isAdminLocked: false }, statusCode: "Inactive" }`

Spender Lock (Inactive) => Unlock

`{ isActive: false, statusCode: "Inactive", lockInfo: { isAdminLocked: false } }` => `{ isActive: false, statusCode: "IssuedInactive" }`

Not Activated => Admin Lock

`{ isActive: false, statusCode: "IssuedInactive" }` => `{ isActive: false, lockInfo: { isAdminLocked: true }, statusCode: "Inactive" }`

Admin Lock (Inactive) => Admin Unlock

`{ isActive: false, lockInfo: { isAdminLocked: true }, statusCode: "Inactive" }` => `{ isActive: false, statusCode: "IssuedInactive" }`

**Note**

> Stolen and Fraud Blocked statuses are not supported for locking actions and should be skipped.

### CORPay Card operations

- Card Format definitions: Ghost, Virtual, Physical
  - “virtual cards” are a separate CorPay card type that we do not support. To implement this, we would need a separate card program id for every org, and virtual cards would be managed separately from physical cards.
  - Center’s virtual cards are implemented as “ghost cards” which are basically physical cards that never actually get physically created.
- We will use the existing ghost card implementation for one-time-use cardsExisting processor-client lib uses CorPay v2 SOAP API, however there seems to be a v3 API in use inside of tools service.
  - Ralph says these are not incremental version differences but different workflows. Center should only be using the v02 version. “The V03, as I was told, was added because some customer wanted to streamline issuing Term cards so they could just make one RPC call instead of two”
  - We should make sure that these descriptions get added somewhere to our code comments to prevent future confusion.
  - CorPay docs are available [here in Sharepoint](https://ctrid.sharepoint.com/sites/Engineering/Shared%20Documents/Forms/AllItems.aspx?id=%2Fsites%2FEngineering%2FShared%20Documents%2FComData&viewid=698c7d06%2D20f4%2D40fc%2Da21e%2D6078ac68a0ad), specifically this document: `Comdata_Web_Services_2_1_Fleet_Credit_Technical_Specifications_061223.docx.pdf`
- How do we manage admin lock?
  - Is this controlled by our Center permissions model?
- How is the one time use implemented?

  - How do we enable this?

    - Cards are created via the `requestCard` / `POST /v3.0/` endpoint in the `cards` service. We currently use this store the (dollar amount) limit, and will need to expand this to include cycleTransactionLimit (and should expect to store other similar values as well).
      - The limit is not actually set in this API call.
    - A new `cardBehavior` enum property will be created and added to the `ICardRequestDto` type (and any related duplicate implementations). This should have values of `standard` and `singleTransaction`.
      - We should also (if missing) add properties to our `Card` types for `cycleTransactionLimit`, etc. and ensure that we are updating them when we receive `card-status` events from CorPay.
        - For now, the initial values for these will be auto-set based on the `cardBehavior` property, but in the future we could have a way to set these for future card types that allow customers to alter the thresholds.
    - The `IProfileLimits.cycleTransactionLimit` property is passed into the "set limit" comdata API call.

      - Sequence of events/APIs to provision a new card and set its limit (which will include cycleTransactionLimit as part of this project):
      - ```mermaid
          sequenceDiagram

              create participant Cards API
              create participant api.requestCard
              Cards API ->> api.requestCard: POST /v3.0
              create participant cards.Service
              api.requestCard ->> cards.Service: getCardProgramInstance
              api.requestCard ->> cards.Service: getCardProgram
              api.requestCard ->> cards.Service: orderNewSupplementaryCard
              cards.Service ->> CorPay: orderNewSupplementaryCard
              api.requestCard ->> cards.Service: addCardToDatabase
              destroy api.requestCard
              api.requestCard ->> cards.Service: writeEvent
              destroy cards.Service
              cards.Service ->> EventStore: card.addCard
              destroy api.requestCard
              destroy Cards API
              api.requestCard ->> Cards API: response
              destroy EventStore


              create participant transactions
              CorPay -) transactions: card-status
              destroy transactions
              transactions ->> sns: card-status-events
              create participant cards.snsService
              sns -) cards.snsService: card-status-events
              cards.snsService ->> cards.snsService: isProvisionRequired ? completeCardProvision
              cards.snsService ->> CorPay: updateCard(provision)
              cards.snsService ->> CorPay: cardProfileLimitUpdateRequest
              cards.snsService ->> CorPay: updateCard(employeeNumber)
              cards.snsService ->> CorPay: virtual ? updateCard(activate)
              destroy cards.snsService
              cards.snsService ->> CorPay: updateCard(fraud alerts)
        ```

  - Where is the one time use check?
    - When using CycleTransactionLimit, the logic happens within CorPay’s system. We can implement single-use by setting CycleTransactionLimit=1 with a cycle
    - They post updates this via the card/status endpoint in the transactions service, which submits an event to the cid-${env}-processor-card-e427e-8942-4485.fifo SQS to be handled via credit-queue-consumer
  - Where is the "deactivate" and "close" after settle logic?
    - CycleTransactionLimit ensures that the card will decline transactions as soon as it reaches zero, cycle forever, transaction limit starts as 1 but then goes to 0.
    - See below for auto-close.
  - ??? - do we need to set the cycle reset time to NEVER?
    - Yes. This should be IProfileLimits.cycleType / ComdataProxyClient.createProfileLimits()
    - Currently stored as an undocumented string. Make an enum for this. Values should be: M = Monthly; W = Weekly; T = Never Reset (but also double check CorPay documentation to ensure these are the only possible values for all APIs).
  - How do we auto-close?
    - We will add this logic to the card-event handler in cards responding to events from credit-queue-consumer
      - opportunity for improvement: add SNS→SQS routing for SNS(card-transaction) -> cards
        - For pulumi config, see dwolla: https://github.com/touchstone-id/core/blob/main/pulumi/dwolla/src/index.ts#L188-L200
        - For notes on how to use the “automatic” handling of SNS-formatted data routed to SQS, see https://github.com/touchstone-id/cloud/pull/6536
        - However, additional work would be required to modernize cards service, which is very old and has custom handling for SNS messages instead of the standard invokeEventBusEvent or onQueuedMessagesEvent lifecycle methods. This may introduce more risk than we are willing to take on.
      - Recommend adding a new closedAt timestamp property to ICard and/or ICardResponse (we should try to merge these) so that the GET /v3.0 endpoint can filter on closed-date in order to help the spender/booking matching algorithm support recently-closed cards.
      - Recommend updating the get-cards dynamoDB query to add filters for card type, status (and possibly closedAt from previous bullet point). Queries currently always load all cards and then filter after the fact. The number of cards will start to grow very quickly with single-use virtual cards.
    - CorPay provides a CycleTransactionLimit and related properties that will enforce N transactions (1, per the spec). We will still need to look at the related “num remaining” property and close the card when that reaches zero.
    - Chris/Ed chatted with Bruce, Paulina, Ralph on the CAT team to get a better understanding of the existing setup and have a plan that should reduce the risk of future conflicts.

## One-time-use Virtual Cards

**Type/interface changes**

We need a way to identify the card as a having a limited number of transactions before the card is auto-closed.

### Bulk Operations

-One time Cards

-Admin lock

#### Enhancements for Bulk Import Process

**Export**

Add a new column labeled cardLock in the CSV file for user management, positioned before the cardLimit column. The possible values for cardLock are:

- _not locked_ - Card is not currently locked.
- _admin lock_ - Card is currently under an administrative lock.
- _lock_ - Card is currently locked.
- _Blank_ - No physical card exists for the user.

Endpoint for Users Export

```javascript
this.on("GET", "/v3.0/export", GetUser.exportUsers.bind(GetUser));
```

Modifications to the exportUsers Function:
Currently, we store an array of headers that are displayed in the export CSV file. The current list looks like this:

```javascript
const columns = [
  "firstName",
  "lastName",
  "emailAddress",
  "employeeID",
  "phone",
  "FM",
  "delegateTo",
  "orderCard",
  "cardLimit",
  "defaultApprover",
  "address1",
  "address2",
  "city",
  "state",
  "zipCode",
  "country",
  "insightsCostCenter",
  "defaultCostCenter",
  "costCenters",
  "welcomeEmail",
];
```

Based on the requirement, we need to add a new item cardLock to the array before cardLimit. The updated array will look like this:

```javascript
const columns = [
  "firstName",
  "lastName",
  "emailAddress",
  "employeeID",
  "phone",
  "FM",
  "delegateTo",
  "orderCard",
  "cardLock",
  "cardLimit",
  "defaultApprover",
  "address1",
  "address2",
  "city",
  "state",
  "zipCode",
  "country",
  "insightsCostCenter",
  "defaultCostCenter",
  "costCenters",
  "welcomeEmail",
];
```

Within the function, iterate over each column and insert the correct values using a switch/case structure. We need to add a new case for handling cardLock:

```javascript
case "cardLock": {
    if (cardExists && ![“Inactive"].includes(cardStatus)) {
        cellValue = "not locked";
    } else if (cardExists && cardStatus === "Inactive" &&   lockInfo.isAdminLocked === true) {
        cellValue = "admin lock";
    } else if (cardExists && cardStatus === "Inactive" && lockInfo.isAdminLocked === false) {
        cellValue = "lock";
    } else if (!cardExists) {
        cellValue = "";
    }
    break;
}
```

Bulk Import Process Updates

**Upload**

During the upload, each card's lock status will be updated according to the cardLock column's value in the CSV file.
Physical Cards Only: Bulk upload supports only the order of physical cards.

**Importing Process Schema**

**Endpoint for Verification**

The first endpoint called during user import is:

```javascript
this.on("GET", "/v3.0/verifyfile/{filename}", GetUser.verifyUserFile.bind(GetUser));
```

This endpoint verifies that the file is legitimate for import. In the verifyUserFile function, we must update the REQUIRED_SINGULAR_COLUMNS array to include the new cardLock column.

Updated Array

```javascript
const REQUIRED_SINGULAR_COLUMNS = [
  "firstName",
  "lastName",
  "emailAddress",
  "employeeID",
  "phone",
  "FM",
  "orderCard",
  "cardLock",
  "cardLimit",
  "defaultApprover",
  "address1",
  "address2",
  "city",
  "state",
  "zipCode",
  "country",
  "defaultCostCenter",
];
```

Error Validation

In the same function, errors are validated as follows:

```javascript
const errors = [
  ImportUsers.validateFirstName(record.firstName),
  ImportUsers.validateLastName(record.lastName),
  ImportUsers.validateEmail(record.emailAddress, duplicatedEmails),
  ImportUsers.validateEmailForAvailabilityInOtherOrgs(record.emailAddress, emailsFromOtherOrgs),
  ImportUsers.validateDefaultCostCenter(
    record.defaultCostCenter,
    activeCostCenters,
    duplicatedCostCenters,
  ),
  ImportUsers.validateCostCenters(record.costCenters, allCostCenters, duplicatedCostCenters),
  ImportUsers.validateCostCenters(record.insightsCostCenter, allCostCenters, duplicatedCostCenters),
  ImportUsers.validateFM(record.FM?.toLowerCase()),
  ImportUsers.validateDefaultApproval(record.defaultApprover, allUsersForCheck),
  ImportUsers.validateDelegate(record.delegateTo, allUsersForCheck),
  ImportUsers.validateAddress(record),
  ImportUsers.validateCardLimit(record),
  ImportUsers.validatePhone(record.phone),
  ImportUsers.validateReimbursementPolicy(record.reimbursementPolicy),
];
```

We need to add a validation for cardLock:

`ImportUsers.validateCardLock(record.cardLock);`

This function will check that only valid options are used in the column (not locked, lock, admin lock, blank). In other cases, it should add an error to the download error file and mark the row as "Card lock value is not valid." Additionally, this function must check that the card status is eligible for locking, as Stolen and Fraudblocked statuses are not supported, and we should identify in the error file that the lock action will not be executed.

**Import Job Steps**

After verification, we run the importer job, which includes multiple steps:

```javascript
enum ImportJobSteps {
    importUsers = 'importUsers',
    processDelegates = 'processDelegates',
    importDefaultApprover = 'importDefaultApprover',
    createTmcUsers = 'createTmcUsers',
    updateTmcUsers = 'updateTmcUsers',
    updateUsersData = 'updateUsersData',
    orderCards = 'orderCards',
    updateCardsData = 'updateCardsData',
    processEmail = 'processEmail'
}
```

**Updating cardLock in Existing Users**

For cardLock implementation in user imports, we should leverage a similar approach to the cardLimit update. Note that the cardLimit update for existing users with cards and for new users with cards differs.
In importUsers.ts, the function processExistingUserRecord compares existing user values with those from the CSV file. Here, we update the cardLimit and should also add the cardLock update:

```javascript
if (isUserHasAvailableCards && cardLock value is valid) {
    call "PUT", "/v3.0/{cardID}/status" with correct status
}
```

Refer to the examples described in "Card Changes on Lock/Unlock Actions". The PUT request to /v3.0/{cardID}/status should set the correct statusCode, isActive, and lockInfo properties based on the received action and new status. Stolen and FraudBlocked statuses are not supported.

Updating cardLock for New Users
The process for updating cardLock for a new user is a little different from updating an existing user. We have a separate step in the importer job for handling card ordering, which calls ImportJobSteps.orderCards.
In the processNewUserRecord function, we check if the user specified a card ordering step in the CSV file. If orderCard === "Yes" and cardLimit exists, then we add this card to the future cardOrderingStep:

```javascript
if (
  record.orderCard?.toLowerCase() === CONSTANTS.YES &&
  ImportUsers.isAddressExist(newUser.billingAddress)
) {
  const cardLimit = ImportUsers.getCardLimit(record);
  if (cardLimit) {
    cards[newUser.ID] = cardLimit;
    newUser.cardOrdering.status = "pending";
  } else {
    errors.push("Card not ordered - cardLimit value is not valid");
  }
}
```

This card info is then handled in the importer during the ImportJobSteps.orderCards step, initiating the order cards processing:

```javascript
case ImportJobSteps.orderCards: {
    usersDataForUpdate = {};
    const cardsData = operations.find((item) => item.name === ImportJobSteps.importUsers)?.response?.cardsData;

    if (cardsData && Object.keys(cardsData).length) {
        await CIDUtils.wait(1000);
        operation.status = JobStatus.active;
        operation.progress = {
            ordered: 0,
            errored: 0,
            total: Object.keys(cardsData).length || 0,
        };
        await ImportUsers.updateOperations(ctx, importJob, operations);
        const cardResult: any = await OrderCardsProcess.go(ctx, cardsData, importJob.orgID, importJob, fileName, bucket);
    }
}
```

The OrderCardsProcess.go function receives cards from the import users step and requests cards bulk creation:

static async go(
ctx: IContext,
cardsData: Record<string, number>,
orgID: string,
jobData: IImportJob,
fileName: string,
externalBucket?: string,
) {
try {
ctx.logger.info(`Card ordering for org id = ${orgID}`);
const usersRequestedCards = cardsData
? Object.keys(cardsData).map((key) => ({ userID: key, cardLimit: cardsData[key] })) // set cardLimit passed from importUsers process
: [];
const request: any = CIDUtils.getLambdaServiceRequest("cards", 3, 0, "POST", "/v3.0/bulk", ctx);
request.options = { httpOptions: { timeout: 30000 } };
request.body = reqBody;
request.queryParams = { orgid: orgID, includecardsobj: true, skipevent: true };
}
}

To make cardLock functionality work for new users, we need to update the mentioned functions to pass and handle the additional value.

First, in the processNewUserRecord function, we need to check if cardLock was specified in the file, and if it was, then pass it to the orderCards step:

if (record.orderCard?.toLowerCase() === CONSTANTS.YES && ImportUsers.isAddressExist(newUser.billingAddress)) {
const cardLimit = ImportUsers.getCardLimit(record);
if (cardLimit) {
cards[newUser.ID] = { cardLimit };
newUser.cardOrdering.status = "pending";
if (cardLock) {
cards[newUser.ID] = { ...cards[newUser.ID], cardLock };
}
} else {
errors.push("Card not ordered - cardLimit value is not valid");
}
}

Then in the OrderCardsProcess.go function, we must read the cardLock value and pass it to the bulk card request:

static async go(
ctx: IContext,
cardsData: Record<string, number>,
orgID: string,
jobData: IImportJob,
fileName: string,
externalBucket?: string,
) {
try {
ctx.logger.info(`Card ordering for org id = ${orgID}`);
const usersRequestedCards = cardsData ? Object.keys(cardsData).map((key) => ({
userID: key,
cardLimit: cardsData[key].cardLimit,
cardLock: cardsData[key].cardLock
})) : [];
}
}

We must then update the following to receive the new cardLock parameter and handle it:
javascript
this.on("POST", "/v3.0/bulk", API.bulkRequestCard.bind(API));
After card creation in v3.0/bulk, if cardLock was specified, we will need to call:

"PUT", "/v3.0/{cardID}/status"

Mapper Logic

- Card Lock = not locked:
  - If the card exists and has the status Inactive, change the card status to Open (must update PUT, /v3.0/{cardID}/status to set lockInfo.isAdminLocked property).
  - If the card exists and has a status other than Inactive, no changes are needed.
- Card Lock = lock:
  - If the card exists and has the status Open, change the card status to Inactive (must update PUT, /v3.0/{cardID}/status to set lockInfo.isAdminLocked property).
  - If the card exists and has a status other than Open, no changes are needed.
- Card Lock = admin lock:
  - If the card exists and has the status Inactive, change the card status to Open (must update PUT, /v3.0/{cardID}/status to set lockInfo.isAdminLocked property).
  - If the card exists and has a status other than Inactive, no changes are needed.
- Card Lock = blank:
  - No action needed.

LimitFrequency Column Update Instructions

To update the LimitFrequency column, follow the same steps as for the cardLock column. The process involves updating the array of accepted columns, adding a verification step for errors, and handling existing records and new user records differently. Please refer to the sections "Updating cardLock for New Users" and "Updating cardLock in Existing Users" for detailed instructions. Apply the same steps for setting limitFrequency, but instead of calling the card/status endpoint in the cards service, use a separate endpoint for setting the frequency.

Endpoint for Setting Frequency
Endpoint: PUT v3.0/${cardID}/frequency
URL Parameter:

- cardID – The card ID from the Cards table

Body Parameters:

- { frequency } with possible values: Never and Monthly

Response:

- Returns 204 No Content on success

Import Behavior
When importing data, the following rules apply:

- One-time Virtual Card Frequency:
  - Hardcoded to Never and should not be changed.
- If the Card is Currently Set to a Monthly Frequency:
  - blank = no change
  - monthly = no change
  - never = change to Never

The existing balance amount will be maintained.

- If the Card is Currently Set to Never Frequency:
  - blank = no change
  - monthly = change from Never to Monthly
  - never = change to Never

## Feature Flags

To ensure an effective rollout of new features, all changes should be backward compatible, preventing any impact on mobile functionality. In the case this is unavoidable, we should maintain separate endpoints for new features until all front end applications are prepared to switch over. A successful rollout will require working closely with the mobile engineering team to preserve a positive customer experience.

To ensure consistent and clear feature flag naming, we will adhere to the following guidelines:

- Each flag name should clearly describe its purpose and scope, using an action- or behavior-oriented structure (e.g., RolloutAdminLock, RolloutCardStatusViewEnhancements).
- Each flag should allow attributes to be passed in that allow the flag to be turned on for specific email addresses, userIDs, and orgIDs. Because these features will only be accessible via interaction with the front end, the flag evaluations can live in the RTE app without the need for additional logic to live in back end services.

### Specific Flag Names

- Admin Lock: release-admin-lock
  - Description: Release the admin lock feature, allowing administrators to lock and unlock cards.
- One-Time Card: release-one-time-card
  - Description: Release the one-time card feature, enabling the issuance and management of single-use virtual cards.
- Card Management Enhancements: release-card-management-enhancements
  - Description: Release enhancements to card management and view functionalities, providing a more comprehensive and user-friendly interface.
- Bulk Operations: release-bulk-admin-lock-and-one-time-card-enhancements
- Description: Rollout the changes to bulk operations for admin lock and one time card features.

## Reference

### One-time payment card questions

- Multi settle scenarios, e.g. airfare purchase with multiple tickets and/or separate up-charges
  - We don’t know how CorPay CycleTransactionLimit works with these “virtual settlement” situations so we will need to test a couple scenarios.
  - If this does not work we will need to manage customer expectations
- Spotnana purchase for multiple types of travel: e.g. one booking for air+vehicle+hotel
  - This will almost certainly NOT work for one-time payment cards because Spotnana processes the charges for each vendor separately.
- Multi auth, e.g. opening bar tabs, $1 verify, then final, or hotel, auth the card but don't settle on checkin, this becomes 2 expenses, one settles, one declines
  - CorPay’s CycleTransactionLimit should handle this just fine, but we will need to test.
  - Also need to ensure customers are aware that this is possible and expenses will be created for both AUTH events, but any extras will be deleted as soon as the first settle event arrives (Need to confirm, if we don’t close the other expense automatically we might want to add this, chat with Product).
- The spender matching algorithm currently relies on CardStatus.Open and will need to be updated update to include Closed (and others?) cards to account for single-use payments.
  - Worth considering a way to search for “closed after YYMMDD” or similar as a way to only include cards likely to be related to recent bookings.
  - May also need to adjust scoring (i.e. algo weights) to prefer open cards (or recently-closed vs long-time-ago closed)
- What do we do with level2 data for closed cards? Need to ensure this is still ingested (travel data can arrive days/weeks after settlement).

### Links to Resources

[Virtual Cards API](https://centerid.atlassian.net/wiki/spaces/IAD/pages/436338986/Virtual+Cards+-+API)
