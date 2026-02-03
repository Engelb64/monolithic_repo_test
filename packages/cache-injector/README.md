# @core/cache-injector

## What is it for?

This library keeps a cache of all items from various services. It is especially helpful when you want to return records with extra information from other services on them. For example, Expenses uses this service put a cost center's, expense type's, and user's name on an expense where there would otherwise just be an ID.

## Usage

The package provides four functions: `inject`, `extract`, `overrideService` and `clearCache`. The library uses the lambdaServiceRequest dependency on ctx, so make sure you include this on your ctx.

### inject

```TypeScript
function inject(
    target: Object | Object[],
    injections: IInjection[],
    orgID: string,
    ctx: IContext
) => Promise<void>
```

`inject` is an async function that takes a target object and mutates it, injecting properties onto it as specified by the user. The `injections` array of `IInjection` objects describes how this should be done.

```TypeScript
interface IInjection {
	path: string;
	service: Service;
	IDName: string;
	injectName: string;
	injectValue: string | ((data: any) => string);
	reqProps?: string[];
}
```

`path` directs the injector to an object which has a cost center, expense type or user ID on it. An expense, for instance, has a property called `currentApprover` which has a `user` property on it. That user property contains as user ID called `ID`. This is an object that an `IInjection` can work on. A path to this object would be `currentApprover.user`. The expense object itself is also a valid object, however. It contains properties `costCenterID` and `expenseTypeID` which could also be used by the injector. A path to the expense itself is an empty string: `""`.

The `approvers` object is an array of approvers on an expense onto which you also might want to inject information. To accommodate this, an `IInjection` path can include a `[*]` to signify that all members of an array should be taken. The path for this would be `approvers[*]`.

`service` refers to the service that is needed to make the injection. Injector has a certain set of services it recognizes, which can be found on the `Service` type. If this library doesn't have the service you need, please add it! The service requires `lambdaServiceRequest` which can be used to add services.

`IDName` is the name of ID on the target object that can be used to look up information on the external service. For example, `approvers[*]` have IDs on them called `userID` which can be used to find and inject other information about users.

`injectName` is the name of the property you want to inject. If you are using `userID` to get a users name, for instance, this could be set to `fullName` or `userFullName` or `name` depending on what the API's requirements are.

`injectValue` This can either be a string, or a function. If it is a string, the it is the name of the property on the external service's object which you are injecting. If you are using `costCenterID` on the target to get a `costCenterName` you would use `name` to pull the name off of the corresponding cost center object. If it is a function, then it will receive a set of properties from the external service and should return whatever value desired.

`reqProp` is only required if you gave `injectValue` a function. This is an array of string which represents the names of the properties you need from the external service object.

#### example

Pretend we have an expense with these properties:

```TypeScript
import { inject } from "@core/cache-injector";

// a target object, an expense
const expense: IExpense = {
    ID: "6aeee3b9-dda4-42d1-8f5d-6128cbac0be5",
    status: "submitted",
    transactionID: "380013649218806",
    orgID: "a5b1eedd-de98-4e4d-b54f-a348ca9912cd",
    expenseTypeID: "ad305a52-37e8-4a8e-969d-4585060e96bc",
    costCenterID: "55a0b7ee-5aba-442b-b0f2-19ad645f03a3",
    currentApprover: {
        user: {
            ID: "5c2f9e06e8d4b10e77e2f53e"
        },
    }
    approvers: [
        {
          dateTime: "2020-08-03T22:35:09.462Z",
          userID: "5ebd8a87dfa0270cbf5796d8",
          status: "skipped"
        },
        {
          dateTime: "2020-08-03T22:35:09.462Z",
          userID: "5e5ec2648fce6e0d875db53d",
          status: "pending"
        }
    ],
    userID: "5c2ec9ff3598bf227f190b2b",
    postedDateTime: "2020-08-03T22:33:41.000Z",
    amount: 1230
};

// Our injection objects
const injections: IInjection[] = [
    {
        path: "currentApprover.user",
        IDName: "ID",
        service: "users",
        injectName: "name",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"] // reqProps needed because injectValue is a function.
    },
    {
        path: "approvers[*]", // Injections will happen on every user in the approvers array.
        IDName: "userID",
        service: "users",
        injectName: "userFullName",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`, // Inject a full name.
        reqProps: ["firstName", "lastName"]
    },
    {
        path: "", // Inject information on the expense itself, not a nested object.
        IDName: "costCenterID",
        service: "costCenters",
        injectName: "costCenterName",
        injectValue: "name" // reqProps not needed here, property name is known from injectName.
    },
    {
        path: "",
        IDName: "expenseTypeID",
        service: "expenseTypes",
        injectName: "expenseTypeName",
        injectValue: "name"
    }
];

await inject(expense, injections, expense.orgID, ctx);
```

Your new expense should now look something like this:

```TypeScript
{
    ID: "6aeee3b9-dda4-42d1-8f5d-6128cbac0be5",
    status: "submitted",
    transactionID: "380013649218806",
    orgID: "a5b1eedd-de98-4e4d-b54f-a348ca9912cd",
    expenseTypeID: "ad305a52-37e8-4a8e-969d-4585060e96bc",
    expenseTypeName: "Software Licenses", // New!
    costCenterID: "55a0b7ee-5aba-442b-b0f2-19ad645f03a3",
    costCenterName: "Transportation", // New!
    currentApprover: {
        user: {
            name: "Iniego Montoyo", // New!
            ID: "5c2f9e06e8d4b10e77e2f53e"
        },
    }
    approvers: [
        {
            userFullName: "Miriam Maisel", // New!
            dateTime: "2020-08-03T22:35:09.462Z",
            userID: "5ebd8a87dfa0270cbf5796d8",
            status: "skipped"
        },
        {
            userFullName: "John Wick", // New!
            dateTime: "2020-08-03T22:35:09.462Z",
            userID: "5e29e01a01cf790de224fe26",
            status: "pending"
        }
    ],
    userID: "5c2ec9ff3598bf227f190b2b",
    postedDateTime: "2020-08-03T22:33:41.000Z",
    amount: 1230
}
```

The requested properties for all the users, cost centers and expense types in this org are now cached in the lambda for up to 5 minutes so subsequent injections which need these properties should be very fast.

### extract

```TypeScript
function extract(
    service: Service,
    properties: string[],
    orgID: string,
    ID: string | null,
    ctx: IContext
) => Promise<any | any[] | null>
```

`service` is the name of the external service you need items from. `properties` is the list of properties that you need from those items (ID will be included whether or not you put it in the properties array). If `ID` is provided, then this function will return only the item with that ID.

Whether or not an ID is provided, all items will be cached with the provided properties.

The function returns a promise which resolves to either an array of objects containing the requested properties if `ID` is not given, or a single object with the requested properties if it is not. If `ID` is provided, to extract after a set of items has been cached, but the corresponding item is not found in the cache, `extract` will call the service again, re-cache and find the item. If the item still cannot be found, the promise will resolve to `null`.

### overrideService

```TypeScript
function overrideService(
    orgID: string,
    service: Service,
    override: () => Promise<any[]>
) => void {
```

`overrideService` gives you an alternate way to get eternal data. Given an `orgID`, `service` and an `override` function, the `overrideService` function will call `override` for all requests for the given service in the given org. This can be useful, for instance, when calling expense types from the Expenses service. Expense types come from the same lambda as expenses, and the default method for retrieving them is calling the lambda. It's not a good idea for a lambda to call itself, so an alternate method of getting those can be given to the override function. The override function must return an array of objects from the service you want it to retrieve data from.

### clearCache

```TypeScript
function clearCache(
    orgID: string,
    service?: Service
) => void
```

`clearCache` does exactly what it sounds like: it clears the cache! The cache has service data grouped under org data. If a service is provided, only the cached items for that service are cleared. If no service is given, the org's whole cache is cleared.
