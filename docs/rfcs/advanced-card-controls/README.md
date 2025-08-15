# RFC: Advanced Card Controls

[https://linear.app/centerid/project/advanced-card-controls-and-card-templates-phase-1-prd-bd5dba25150d/overview](https://linear.app/centerid/project/advanced-card-controls-and-card-templates-phase-1-prd-bd5dba25150d/overview)

## Table of Contents

[Research Notes](https://www.notion.so/Research-Notes-15066dcb7f0e8077bc93cfba0e33eb5f?pvs=21)

## PRD

[https://centerid.atlassian.net/wiki/spaces/PM/pages/1315635201/Advanced+Card+Controls+and+Card+Templates+Phase+1+-+PRD](https://centerid.atlassian.net/wiki/spaces/PM/pages/1315635201/Advanced+Card+Controls+and+Card+Templates+Phase+1+-+PRD)

## Problem

- …

## Solution

- …

## Terminology

- CDC
  - Change Data Capture. In our case, this refers to the stream from dynamodb or mongodb and the lambda handler that transforms and publishes changes/deltas to SNS.
- Card Profile
  - Corpay API term that may or may not refer to something similar to Card Template.
  - To avoid confusion, do not use “Profile” to refer to what we are building.
- Card Template
  - A set of shared behavior (limits, filtering, etc) that can be applied to one or more individual cards.
- MCC or Merchant Category Code
  - 4-character numeric string identifying the category of a card transaction.
  - e.g. `4511: Air Carriers, Airlines (NEC)`
  - Many larger travel-related merchants are given their own unique value.
    - e.g. `3069: Sun Country Airlines: SUNCNTRY`
  - Some merchants will use different MCCs depending on the item/service being purchased.
  - MCCs are defined via ISO 18245:
    - [https://en.wikipedia.org/wiki/Merchant_category_code](https://en.wikipedia.org/wiki/Merchant_category_code)
    - [https://en.wikipedia.org/wiki/ISO_18245](https://en.wikipedia.org/wiki/ISO_18245)
  - Mastercard overrides some of the ISO 18245 values with their own list. The 2024-10-08 version is available here, which we will use as our source of truth:
    - [https://www.mastercard.us/content/dam/public/mastercardcom/na/global-site/documents/mastercard-quick-reference-booklet-merchant.pdf](https://www.mastercard.us/content/dam/public/mastercardcom/na/global-site/documents/mastercard-quick-reference-booklet-merchant.pdf)
- MCC Group
  - Our use of this term specifically refers to the MCC Group (`mccGroup` or `groupName`) from Corpay.
    - Corpay has informed us that their 2013 document is still the best source of truth, however we will be augmenting the travel-related MCCs with the more updated list from Mastercard.
      - [https://resourcecenter.comdata.com/wp-content/uploads/sites/4/2019/10/Merchant_Groups_and_Category_Codes_MCCs.pdf](https://resourcecenter.comdata.com/wp-content/uploads/sites/4/2019/10/Merchant_Groups_and_Category_Codes_MCCs.pdf)
  - ⚠️ *Do not confuse this with the same term used by ISO 18245 and Mastercard, which refers to similar grouping of MCCs but **does not** line up with Corpay usage.*

## Naming and other conventions

Establish new naming conventions for certain resources, and communicate these out to the wider team.

- App organization:
  - The `src/` directory of existing `LambdaAPI` services should be rearranged to move the LambdaAPI handler into its own subdirectory and allow
    - `src/service/` Existing/legacy LambdaAPI code tree
    - `src/handlers/` Directory containing new handlers, e.g.:
      - `src/handlers/cdc/*/main.ts` for CDC handlers
      - `src/handlers/sqs/*/main.ts` for SQS handlers
    - Naming conventions for shared resources is still TBD. E.g. `adapters` or `common`
  - `apps/*/src/handlers/cdc{TableName}.ts`
    - input: change stream from dynamodb or mongodb
    - output: SNS message on queue `cid-{env}-cdc-{tablename}.fifo`
      - Fifo to prevent parallel execution delivering messages out of order to downstream SQS that need changes to be in order.
      - Format TBD:
        - `fast-json-patch` can generate a json-patch diff but we need something compatible with SNS subscription filters: [https://docs.aws.amazon.com/sns/latest/dg/sns-subscription-filter-policies.html](https://docs.aws.amazon.com/sns/latest/dg/sns-subscription-filter-policies.html).
        - Object containing `old` and `new` properties with full objects can work for many things but would be problematic for large entities like `Expense` that are too big for SNS/SQS messages.
    - Long term goals:
      - Consolidate into a single “app” to discourage redundant implementations. Ideally there should be only one change stream handler generating deltas for each table.
      - Replace/rename existing implementations like `users/src/default-approver/handlers/defaultApproverDBStream.ts`
- SNS
  - See above for `cid-{env}-cdc-{tablename}`
- SQS
  - Queues should be named according to the service consuming them, e.g. `cid-{env}-{serviceName}-{datatype}-{action}` (remove dashes from serviceName)

## Technologies

- Compute - AWS Lambda
- Database - AWS DynamoDB
- Queues - AWS SQS
- Pub Sub Notifications - AWS SNS
- API - AWS API Gateway

---

## Technical Implementation: Data Schemas

### MCC and MCC Group List

- Produce an updated file that includes MCCs and MCC Group values:
  - Should be available as a package to both frontend and backend apps.
  - Start with `center-sdk`: ‣
    - In order to support both FE+BE consumption, this will need to move to another/new package.
    - See [Chris Petersen](@ex-nerd) for text file with values extracted from the Mastercard and Corpay PDFs.
  - Include appropriate transformation/extraction functions to:
    - match needs of existing files (e.g. “hotel MCCs” for travel)
    - interact with MCCs by group (for `CardTemplate` merchant filtering UI)
- If feasible:
  - Replace or merge into existing implementations in the code base:
    - `expenses`: https://github.com/touchstone-id/core/blob/main/apps/expenses/src/service/merchant-categories.json
    - `ExpenseTypeRecommender`: https://github.com/touchstone-id/core/blob/main/apps/expenses/src/service/ExpenseTypeRecommender/data/merchant-categories.json
    - `MerchantGroupEnum`: https://github.com/touchstone-id/core/blob/main/packages/center-sdk/src/merchants/IMerchant.ts

Proposed data formats:

```tsx
export type MCC = {
  /** The MCC code itself */
  ID: string;
  /** MCC name from Mastercard */
  name: string;
  /** Abbreviated airline name */
  airlineAbbreviation?: string;
};

type MCCGroup = {
  ID: string; // aka Corpay mccGroup, e.g. "300001"
  code: string; // aka Corpay groupName, e.g. "fuel"
  name: string; // e.g. "Fuel and Service Stations"
  mccs: Record<string, MCC>;
};

/*
 * Additional values will be defined to hold the actual values
 * and provide similar functionality to existing MCC list code.
 */
```

### Card Templates

- Required functions/methods to interact with rules for MCC/Group:
  - FE: count/display number of MCCs selected within each group
    - must be aware of:
      - if selected group, subtract deselected MCCs
      - if group not selected, total of manually selected MCCs
  - FE: count total number of selected MCCs within a rule
    - Figma shows the list of rules displaying the total number of MCCs affected by that rule.
  - FE: `isPartiallySelected` to change the group checkbox to a “dash” box
    - must be aware of:
      - group selected but has >0 deselected
      - group not selected but has >0 selected
  - FE+BE: Check if mcc and/or group is present in `RestrictionRule`
    - must be aware of:
      - "in" is specifically in an allow or spendingLimit rule
      - "in" is an mcc that is NOT in a deny rule
    - FE: Additional function will be needed to loop over all rules (both `RestrictionRule` and `LimitRule`) except the one currently being edited, and produce a set of MCCs that should be disabled from the `LimitRule` selector workflow.

The `CardTemplate` type:

```tsx
type SelectedMccGroup = {
  /**
   * TODO: We are still waiting on info from Corpay that will
   *.      decide if we need one/both of these values:
   */
  groupID: string;
  groupName: string;
};

type BaseMerchantRule = {
  /** Groups explicitly selected */
  mccGroups: SelectedMccGroup[];
  /** Individual MCCs explicitly selected from groups that were NOT selected */
  mccs: string[];
};

export type RestrictionRule = BaseMerchantRule & {
  controlType: "allow" | "deny";
};

export type LimitRule = BaseMerchantRule & {
  controlType: "spendingLimit";

  cardLimit: number;
  dailyLimit: number;
  transactionLimit: number;
};

export type CardMerchantRules = {
  /**
   * Users are only allowed to have zero or one instance of a
   * RestrictionRule: no restriction, allow, deny.
   */
  restrict?: RestrictionRule;
  /**
   * Users are allowed to specify as many LimitRule entries as
   * they need to (e.g. different limits for different MCCs).
   */
  limit?: LimitRule[];
};

type Cadence = "1" | "2" | ... | "28" | "daily" | "Monday" | "Tuesday" | ... | "Sunday" | "never" | "00";

export type CardTemplate = {
	ID: string;

	/**
	 * ⚠️ Should we get rid of CardMerchantRules and flatten the rules
	 * into the Template itself?
	 */
	rules?: CardMerchantRules;

	name: string;
	description?: string;
	isDefault?: boolean;
	cardBehavior: "standard" | "singleTransaction" | "~~neverReset~~";
	cadence?: Cadence;
	cardLimit?: number;
	dailyLimit?: number;
	transactionLimit?: number;
	createdAt: string;
	updatedAt: string;
};
```

### Cards

Changes to existing card/`ICard` structure:

- Add `cardTemplateID`
- Adjust behavior for template changes to `cardBehavior==neverReset` (ensure that behavior remains the same for `template.cadence == never`)

## Feature flag

The phase1 will be hidden behind `release-advanced-card-controls-and-templates` flag. For phase2 we’ll create a new flag and set up LaunchDarkly to make phase1 flag required for phase2 flag.

## Technical Implementation: APIs

### card-templates

**POST cards/v3.0/bulk** - bulk update template for cards (new endpoint)

Request:

```jsx
"BulkCardTemplate": {
      "type": "object",
      "properties": {
        "ID": { "type": "string" },
        "cardIds": { "type": "array", "items": { "type": "string" } }
      },
      "required": ["ID", "cardIds"]
    },
```

Response code: 200

**POST card-templates/v3.0 - create new template (new endpoint)**

Request:

```jsx
{
  "$ref": "#/definitions/CardTemplateRequest"
}
```

Response:

```jsx
{
  "$ref": "#/definitions/CardTemplateResponse"
}
```

Response code: 200

**GET card-templates/v3.0/{cardTemplateID} - get card template by id (new endpoint)**

Response:

```jsx
{
  "$ref": "#/definitions/CardTemplateResponse"
}
```

Response code: 200

**GET card-templates/v3.0** - get paginated list of card templates (new endpoint)

**Query param: prefix - search string**

Response:

```json
"PaginatedCardTemplatesList": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "items": {
		          "$ref": "#/definitions/CardTemplateResponse"
			      }
          }
        },
        "pagination": {
          "type": "object",
          "properties": {
            "first": { "type": "string" },
            "last": { "type": "string" },
            "limit": { "type": "number" },
            "next": { "type": ["string", "null"] },
            "offset": { "type": ["string", "null"] },
            "pages": { "type": "number" },
            "previous": { "type": ["string", "null"] },
            "totalItems": { "type": "number" }
          },
          "required": ["next", "limit"]
        }
      },
      "required": ["items", "pagination"]
    },
```

Response code: 200

**DELETE card-templates/v3.0/{cardTemplateID} - delete card template (new endpoint)**

Request: Empty body

Response code: 200

**POST card-templates/v3.0/duplicate/{cardTemplateID} - duplicate card template (new endpoint)**

Request: Empty body

Response:

```jsx
{
  "$ref": "#/definitions/CardTemplateResponse"
}
```

Response code: 200

**PATCH card-templates/v3.0/{cardTemplateID} - update card template, set/remove default (new endpoint)**

Request:

```jsx
{
  "name": "Content Body",
  "in": "body",
  "description": "Card template information to update.",
  "required": true,
  "schema": {
    "$ref": "#/definitions/PatchCardTemplateRequest"
  }
}
"PatchCardTemplateRequest": {
    "type": "array",
    "items": {
      "type": "object",
      "properties": {
        "op": {
          "type": "string",
          "enum": ["add", "replace", "remove"]
        },
        "path": {
          "type": "string"
        },
        "value": {
          "type": "object"
        }
    }
}
// Please check props which we can use for patch
"CardTemplateProps": {
      "type": "object",
      "properties": {
        "name": { "type": ["string", "null"] },
        "description": { "type": ["string", "null"] },
        "isDefault": { "type": ["boolean", "null"] },
        "cardFormat": { "type": ["string", "null"] },
        "cardBehavior": { "type": ["string", "null"] },
        "cadence": { "type": ["string", "null"] },
        "cardLimit": { "type": ["number", "null"] },
        "dailyLimit": { "type": ["number", "null"] },
        "transactionLimit": { "type": ["number", "null"] },
        "rules": {
	        "type": ["array", "null"],
	        "items": {
	          "type": "object"
	          "properties": {
		          "controlType": {
			          "type": "string"
			          "enum": ["allow", "deny", "spendingLimit"]
		          },
		          "limit": {
			          "type": "object",
			          "properties": {
					        "cardLimit": { "type": "number" },
					        "dailyLimit": { "type": "number" },
					        "transactionLimit": { "type": "number" },
			          }
		          },
		          "restrict": {
		            "type": "object",
		            "properties": {
			            "mccs": {
				            "type": "array",
				            "items": { "type": "string" }
			            },
			            "mccGroups": {
				            "type": "array",
				            "items": {
					            "type": "object",
					            "properties": {
						            "groupID": { "type": "string" },
						            "groupName": { "type": "string
					            }
				            }
			            }
		            }
		          }
	          }
	        }
	      }
      }
    },
```

Response:

```jsx
{
  "$ref": "#/definitions/CardTemplateResponse"
}
```

Response code: 200

### cards

**PUT cards/v3.0/{cardID}/template - update card with template info (new endpoint)**

Request:

```jsx
"UpdateCardTemplateRequest": {
      "type": "object",
      "properties": {
        **"cardBehavior": {
	        "type": ["string", "null"],
          "enum": ["standard", "singleTransaction", "neverReset"]
        },
        "cadence": {
	        "type": "string"
        },
        "templateID": {
	        "type": "string"
        },
        "templateName": {
	        "type": "string"
        },
        "scheduledEvents": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "enum": ["admin-lock", "admin-unlock", "close", "limit-change"]
              },
              "effectiveDate": { "type": "string" },
              "endDate": { "type": ["string", "null"] },
              "id": { "type": "string" },
              "limit": { "type": ["number", "null"] },
              "originalLimit": { "type": ["number", "null"] },
              "status": {
                "type": "string",
                "enum": [
                  "active",
                  "canceled",
                  "completed",
                  "creating",
                  "deleting",
                  "failed",
                  "pending",
                  "updating"
                ]
              }
            },
            "required": ["effectiveDate", "type", "id"]
          }
        },**
      },
      "required": ["cardProgramInstanceID", "userID"]
    },
```

Response:

```jsx
{
  "$ref": "#/definitions/CardTemplateResponse"
}
```

Response code: 200

**POST cards/v3.0** - request new card

New properties in request:

```
**"cardBehavior": {
    "type": ["string", "null"],
    "enum": ["standard", "singleTransaction", "neverReset"]
  },
  "cadence": {
    "type": "string"
  },
  "templateID": {
    "type": "string"
  },
  "templateName": {
    "type": "string"
  },**
```

Request with new fields:

```jsx
"NewCardRequest": {
      "type": "object",
      "properties": {
        "billingAddress1": { "type": "string" },
        "billingCity": { "type": "string" },
        "billingState": { "type": "string" },
        "billingCountry": { "type": "string" },
        "billingZipOrPostalCode": { "type": "string" },
        "cardProgramInstanceID": {
          "type": "string",
          "description": "Instance ID of the card program"
        },
        "limit": { "type": "number", "minimum": 1 },
        "userID": {
          "type": "string",
          "description": "ID of the user"
        },
        "isAdminLocked": {
          "type": "boolean"
        },
        **"cardBehavior": {
	        "type": ["string", "null"],
          "enum": ["standard", "singleTransaction", "neverReset", "customCycle"]
        },
        "cadence": {
	        "type": "string"
        },
        "templateID": {
	        "type": "string"
        },
        "templateName": {
	        "type": "string"
        },
        "scheduledEvents": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "enum": ["admin-lock", "admin-unlock", "close", "limit-change"]
              },
              "effectiveDate": { "type": "string" },
              "endDate": { "type": ["string", "null"] },
              "id": { "type": "string" },
              "limit": { "type": ["number", "null"] },
              "originalLimit": { "type": ["number", "null"] },
              "status": {
                "type": "string",
                "enum": [
                  "active",
                  "canceled",
                  "completed",
                  "creating",
                  "deleting",
                  "failed",
                  "pending",
                  "updating"
                ]
              }
            },
            "required": ["effectiveDate", "type", "id"]
          }
        },**
      },
      "required": ["cardProgramInstanceID", "userID"]
    },
```

Response:

```jsx
{
  "$ref": "#/definitions/CardTemplateResponse"
}
```

Response code: 200

**GET cards/v3.0 - get list of cards**

**Query param: templateid - return only cards with these template id**

New Properties:

```jsx
**"templateID": { "type": "string" },
"templateName": { "type": "string" },**
```

Response:

```json
"PaginatedCardList": {
      "type": "object",
      "properties": {
        "items": {
          "type": "array",
          "items": {
					  "$ref": "#/definitions/CardTemplateResponse"
			     }
        },
        "pagination": {
          "type": "object",
          "properties": {
            "first": { "type": "string" },
            "last": { "type": "string" },
            "limit": { "type": "number" },
            "next": { "type": ["string", "null"] },
            "offset": { "type": ["string", "null"] },
            "pages": { "type": "number" },
            "previous": { "type": ["string", "null"] },
            "totalItems": { "type": "number" }
          },
          "required": ["next", "limit"]
        }
      }
    },
```

Response code: 200

**GET /v3.0/{cardID} - get card by id**

New Properties:

```jsx
**"templateID": { "type": "string" },
"templateName": { "type": "string" },**
```

Response:

```
{
  "$ref": "#/definitions/CardTemplateResponse"
}
```

Response code: 200

### Definitions:

```jsx
"CardTemplateRequest": {
      "type": "object",
      "properties": {
        "ID": { "type": "string" },
        "name": { "type": "string" },
        "description": { "type": "string" },
        "isDefault": { "type": "boolean" },
        "cardBehavior": { "type": "string" },
        "cadence": { "type": "string" },
        "cardLimit": { "type": "number" },
        "dailyLimit": { "type": "number" },
        "transactionLimit": { "type": "number" },
        "rules": {
	        "type": "array",
	        "items": {
	          "type": "object"
	          "properties": {
		          "controlType": {
			          "type": "string"
			          "enum": ["allow", "deny", "spendingLimit"]
		          },
		          "limit": {
			          "type": "object",
			          "properties": {
					        "cardLimit": { "type": "number" },
					        "dailyLimit": { "type": "number" },
					        "transactionLimit": { "type": "number" },
			          }
		          },
		          "restrict": {
		            "type": "object",
		            "properties": {
			            "mccs": {
				            "type": "array",
				            "items": { "type": "string" }
			            },
			            "mccGroups": {
				            "type": "array",
				            "items": {
					            "type": "object",
					            "properties": {
						            "groupID": { "type": "string" },
						            "groupName": { "type": "string" },
					            }
				            }
			            }
		            }
		          }
	          }
	        }
	      }
      },
      "required": ["ID", "name"]
    },
```

```jsx
"CardTemplateResponse": {
      "type": "object",
      "properties": {
        "ID": { "type": "string" },
        "name": { "type": "string" },
        "description": { "type": "string" },
        "isDefault": { "type": "boolean" },
        "cardBehavior": { "type": "string" },
        "cadence": { "type": "string" },
        "cardLimit": { "type": "number" },
        "dailyLimit": { "type": "number" },
        "transactionLimit": { "type": "number" },
        "rules": {
	        "type": "array",
	        "items": {
	          "type": "object"
	          "properties": {
		          "controlType": {
			          "type": "string"
			          "enum": ["allow", "deny", "spendingLimit"]
		          },
		          "limit": {
			          "type": "object",
			          "properties": {
					        "cardLimit": { "type": "number" },
					        "dailyLimit": { "type": "number" },
					        "transactionLimit": { "type": "number" },
			          }
		          },
		          "restrict": {
		            "type": "object",
		            "properties": {
			            "mccs": {
				            "type": "array",
				            "items": { "type": "string" }
			            },
			            "mccGroups": {
				            "type": "array",
				            "items": {
					            "type": "object",
					            "properties": {
						            "groupID": { "type": "string" },
						            "groupName": { "type": "string" }
					            }
				            }
			            }
		            }
		          }
	          }
	        }
	      }
      }
    }
```

```jsx
"Card": {
      "type": "object",
      "properties": {
        "ID": {
          "type": "string"
        },
        "cardholderID": {
          "type": "string"
        },
        "cardProgramInstanceID": {
          "type": "string"
        },
        "cardReferenceID": {
          "type": "string",
          "description": "i2c CardReferenceID"
        },
        "last4": {
          "type": "string"
        },
        "orgID": {
          "type": "string"
        },
        "statusCode": {
          "$ref": "#/definitions/StatusCode"
        },
        "firstName": {
          "type": ["string", "null"]
        },
        "lastName": {
          "type": ["string", "null"]
        },
        "expirationYYMM": {
          "type": ["string", "null"]
        },
        "cardBehavior": {
          "type": ["string", "null"],
          "enum": ["standard", "singleTransaction", "neverReset"]
        },
        "cardFormat": {
          "type": ["string", "null"],
          "enum": ["physical", "virtual"]
        },
        "type": {
          "type": "string",
          "enum": ["debit", "credit", "mfa"]
        },
        "limit": { "type": "number" },
        "limitProfile": { "type": "string" },
        "isLimitProfileLocked": { "type": "boolean" },
        "balance": { "type": "number" },
        "replacementFor": { "type": "string" },
        "reissued": {
          "$ref": "#/definitions/Reissued"
        },
        "isProvisioning": { "type": "boolean" },
        "scheduledEvents": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "type": {
                "type": "string",
                "enum": ["admin-lock", "admin-unlock", "close", "limit-change"]
              },
              "effectiveDate": { "type": "string" },
              "endDate": { "type": ["string", "null"] },
              "id": { "type": "string" },
              "limit": { "type": ["number", "null"] },
              "originalLimit": { "type": ["number", "null"] },
              "status": {
                "type": "string",
                "enum": [
                  "active",
                  "canceled",
                  "completed",
                  "creating",
                  "deleting",
                  "failed",
                  "pending",
                  "updating"
                ]
              }
            },
            "required": ["effectiveDate", "type", "id"]
          }
        },
        **"templateID": { "type": "string" },
        "templateName": { "type": "string" },**
        "profileLimits": {
          "type": ["object", "null"],
          "properties": {
            "cycleDay": { "type": "string" },
            "cycleDollarLimit": { "type": "string" },
            "cycleQuantityLimit": { "type": "number" },
            "cycleTransactionLimit": { "type": "number" },
            "cycleType": { "type": "string", "enum": ["M", "W", "T"] },
            "dailyDollarLimit": { "type": "string" },
            "dailyQuantityLimit": { "type": "number" },
            "dailyTransactionLimit": { "type": "number" },
            "openCloseFlag": { "type": "string" },
            "productAvailableFlag": { "type": "string" },
            "transactionDollarLimit": { "type": "string" },
            "transactionQuantityLimit": { "type": "number" }
          }
        },
        "cardLimits": {
          "type": ["object", "null"],
          "properties": {
            "cycleAmountLimit": {
              "type": "number",
              "description": "Total card limit. Also available at ICard.limit"
            },
            "cycleAmountLimitAvailable": {
              "type": "number",
              "description": "Amount of limit available to be spent. Also available at ICard.balance"
            },
            "cycleAmountLimitHold": {
              "type": "number",
              "description": "Amount of the limit that is auth'd but not yet settled"
            },
            "cycleTxnLimit": {
              "type": "number",
              "description": "Maximum number of settled transactions allowed in this cycle"
            },
            "cycleTxnLimitAvailable": {
              "type": "number",
              "description": "Number of allowed transactions remaining to be used"
            },
            "cycleTxnLimitHold": {
              "type": "number",
              "description": "Number of transactions that are auth'd but have not yet settled"
            }
          }
        }
      },
      "required": [
        "ID",
        "cardholderID",
        "cardProgramInstanceID",
        "cardReferenceID",
        "last4",
        "orgID",
        "statusCode",
        "type",
        "limit"
      ]
    },
```

## Technical Implementation: Frontend

### **New UI Components for UI Library**

- **WizardDialog**
  - **Description**: Dialog component for step-by-step wizards. We will use for (Issue/Editing Card, New Template)
  - **Backend Action**: None (UI-only component).

---

### Users Create Page

- **New Components**
  - **TemplateSelection component**
  - **CardLimits component**
  - **AdvancedControls Component**
- **Description**: Updates the issue card section with advanced control options.
- **Backend Action**: Handles advanced card configurations on user creation.
- **Existing component: apps/rte-gateway/utils/mocks.js**
- **API to update**
  - **POST /cards/v3.0**
- **Graphql**
  - **apps/rte-gateway/resolvers/user.js - update input on user creation**

---

### **Cards page (Spender view)**

- **Icon and tooltip to show additional card limits**
  - **Description**: Showing the number of limits on the card in the [spender view ⇒ cards page](https://www.figma.com/design/fx1H6F4hzqO5hMmoRxPZ2Y/Card-Templates?node-id=725-4720&t=1XwuohRiHONx3obI-4).
  - **Backend Action**: Gets the number of limits from API during the request for getting cards.

---

### **Cards Page**

- **FilterBar**
  - **Description**: Adds a "Card Template" filter to the card filtering options.
  - **Backend Action**: Filters card data based on the selected template.
  - Existing component: apps/rte/src/features/CardsPage/FilterBar/index.tsx
  - API: fetch existing templates (new endpoint)
- **Total Card Limit Column**
  - **Description**: Adds icons to visually represent card limit statuses. Add frequency to card limit column.
  - **Backend Action**: None (UI enhancement).
- **Bulk Action Apply Template Dialog (new)**
  - Description: Select card template
  - API: get card templates (update api contracts)
- **UpdateCardsConfirmation Dialog (new)**: Confirms updates to associated cards.
  - **Components**:
    - **Card Limit Summary**: Summarizes the card limits for bulk updates.
    - **Merchant Rules Component**: Defines merchant rules for selected cards.
  - **Backend Action**: Applies bulk template changes to selected cards.
  - API: post bulk cards update (update api contracts)
- **New Card Button**
  - **Description**: Updates to show the IssueCardWizard dialog for creating cards.
  - **Backend Action**: Creates new cards based on wizard input.
  - **API to update**
    - **POST /cards/v3.0**

---

### **Card Details Page**

- **New Components**
  - **CardControls Section**
    - **Description**: Displays advanced control options for individual cards.
    - **Backend Action**: Updates card control settings.
  - **CardLimits Section**
    - **Description**: Shows card spending limits and allows updates.
    - **Backend Action**: Updates card limits.
  - **CardMerchantRules Component**
    - **Description**: Manages merchant categories for the card.
    - **Backend Action**: Updates allowed or blocked merchant categories.
  - **CardHolderDetails Section**
    - **Description**: Displays and edits details about the cardholder.
    - **Backend Action**: Updates cardholder information.
  - **Edit Card Button**
    - **Description**: Updates to show the IssueCardWizard dialog for editing cards.
    - **Backend Action**: Saves card updates based on wizard input.**CardControls Section**
- API
  - **GET cards/v3.0/{cardID}**
  - **GET card-templates/v3.0/{cardTemplateID}**

---

### **Card Templates Page (New Page)**

- **CardTemplates Route**
  - **Description**: Adds a new route for managing card templates with an initial empty page.
  - **Backend Action**: None (UI setup).
- **Template List with Actions**
  - **Description**: Displays card templates with actionable options.
  - **Backend Action**: Fetches and manages the list of templates.
  - API:
    - **GET card-templates/v3.0**
- **New Template Button**
  - **Description**: Adds a button to create new templates.
  - **Action**: Opens **NewTemplateWizard Dialog**.
  - API:
    - **POST card-templates/v3.0**
- **Pagination and Search**
  - **Description**: Enables pagination and search for the template list.
  - **Backend Action**: Fetches filtered and paginated template data.
  - API:
    - **GET card-templates/v3.0**
- **Dialogs**:
  - **SetDefault**: Sets a template as the default.
  - **DeleteConfirmation**: Confirms template deletion.
  - **RemoveDefaultConfirmation**: Confirms removal of a default template.
  - **NewTemplateWizard**: Creates or edits templates with a multi-step wizard.
  - **Backend Action**: Executes template-specific actions (set default, delete, etc.).

---

### Card Template Details Page (New Page)

- **CartDetailsTemplate Route**
  - **Description**: Adds a new route with an initial empty page for template details.
  - **Backend Action**: None (UI setup).
- **Sections**:
  - **CardControls**: Displays advanced card controls.
  - **CardMerchantRules**: Manages merchant categories for the template.
  - **Cards List**: Lists cards associated with the template.
- **Button Actions**:
  - **Modes**: Current and draft modes for editing.
  - **UpdateCardsConfirmation Dialog**: Confirms updates to associated cards.
  - **DiscardChangesConfirmation Dialog**: Confirms discarding unsaved changes.
  - **Notification Toasts**: Displays toasts for save actions.
  - **Backend Action**: Updates template and associated cards.
- API:
  - **GET card-templates/v3.0/{cardTemplateID}**
  - **PATCH** **card-templates/v3.0/{cardTemplateID}**

---

### Center Design Library

### Shared UI Components for Advanced Card Controls

- **CardTemplate Dropdown**
  - **Description**: Dropdown for selecting card templates.
  - **Backend Action**: Fetches and selects templates.
- **Frequency Dropdown**
  - **Description**: Dropdown for setting frequency options.
  - **Backend Action**: Updates frequency settings.
- **Day of the Month Dropdown**
  - **Description**: Dropdown for selecting a specific day of the month.
  - **Backend Action**: Updates schedule settings.
- **Total Card Limit Input**
  - **Description**: Input field for setting the total card limit.
  - **Backend Action**: Updates card limit.
- **Card Limit Summary Component**
  - **Description**: Summarizes card limits across multiple cards.
  - **Backend Action**: None (UI enhancement).
- **CardMerchantRules Component**
  - **Description**: Manages merchant categories for cards.
  - **Backend Action**: Updates merchant category rules.
- **CardLimits Section Component**
  - **Description**: Manages card spending limits.
  - **Backend Action**: Updates card limits.
- **CardAdvancedControls Section Component**
  - **Description**: Displays advanced control options for cards.
  - **Backend Action**: Updates card settings.
- **IssueCardWizard Dialog (Add and Edit Modes)**
  - **Description**: Multi-step wizard for creating or editing cards.
  - **Backend Action**: Handles card creation and updates.
  - **Reusable Components:**
    - **TemplateSelection component**
    - **CardLimits component**
    - **CardAdvancedControls Component**
- **MccPicker Dialog**
  - **Description**: Dialog for selecting merchant category codes (MCC).
  - **Details:**
    - Has access to already existing rules to prevent for example setting limits for already blocked MCC
    - If a group or individual MCC is selected in one rule, the user shouldn’t be able to select it in another rule
    - If a group is selected in one rule and the user tries to select all the individual MCCs in another rule, once the user selected all except one, the last MCC should become not clickable and greyed out
  - **Backend Action**: Updates allowed or blocked MCCs.

## Technical Implementation: Database

### `card-templates-CardTemplates` DynamoDB table

### Schema

- Single Transaction

```json
{
  "PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea",
  "SK": "NAME#One Time Default Template#ID#ABC123",
  "GSI1-PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea#TYPE#SINGLE_TRANSACTION",
  "GSI1-SK": "DEFAULT#TRUE#NAME#One Time Default Template#ID#ABC123",
  "name": "One Time Default Template",
  "description": null,
  "isDefault": true,
  "cardLimit": 20000, //cents?
  "createdAt": "2024-04-10T17:42:34Z",
  "updatedAt": "2024-04-10T17:42:34Z",
  "type": "singleTransaction"
}
```

- Standard with no Merchant Rules

```json
{
  "PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea",
  "SK": "NAME#Default Template#ID#ABC123",
  "GSI1-PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea#TYPE#STANDARD",
  "GSI1-SK": "DEFAULT#TRUE#NAME#Default Template#ID#ABC123",
  "name": "Default Template",
  "description": null,
  "isDefault": true,
  "cadence": "Friday",
  "cardLimit": 200000, //cents?
  "dailyLimit": 50000,
  "transactionLimit": null,
  "createdAt": "2024-04-10T17:42:34Z",
  "updatedAt": "2024-04-10T17:42:34Z",
  "type": "standard"
}
```

- With Merchant Rules

```json
{
  "PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea",
  "SK": "NAME#Custom Template#ID#ABC123",
  "GSI1-PK": "ORG#22002acb-858b-415d-9e33-b02559c555ea#TYPE#STANDARD",
  "GSI1-SK": "DEFAULT#FALSE#NAME#Custom Template#ID#ABC123",
  "name": "Custom Template",
  "description": null,
  "isDefault": false,
  "cadence": "17",
  "cardLimit": 200000, //cents?
	"dailyLimit": 50000,
	"transactionLimit": null,
  "createdAt": "2024-04-10T17:42:34Z",
  "updatedAt": "2024-04-10T17:42:34Z",
  "type": "standard",

  // flattened RestrictionRule to enable querying by this data
  "restrictionType": "allow",
  "restrictionMccs": "1234,2345,3456,4566",
  "restrictionMccGroups": "airlines,lodging,hotels",
  "restrictionExcludedMccs": "airlines:1235,1346;lodging:3333",

  "limitRules": [{
	  "cardLimit": 200000, //cents?
		"dailyLimit": 50000,
		"transactionLimit": null,
	  "mccs": "1234,2345,3456,4566",
	  "mccGroups": [{
		  "id": "airlines",
		  "name": "Airlines",
	  },{
		  "id": "hotels",
		  "name": "Hotels",
	  }],
	},{
		...
	}]
}
```

### Requests

- **Create** - new/duplicate template
- **Update by ID** - edit template
- **Update isDefault by ID** - set/remove default
- **Delete by ID** - delete template
- **Get by ID** - view/edit template
- **Get (ID, name) by type and isDefault=true** - get default template name (e.g. to make other template default)
  - Uses GSI1
- **Get ALL (ID, name) by type** - get template names (for dropdown selector)
  - Uses GSI1 (assuming default goes first followed by other templates in alphabetic order)
- **Get ALL with pagination** - for admin list of templates
  - Uses primary key
- **Search by name (contains?) with pagination** - for admin list of templates
  - Uses primary key (for prefix search we can use SK, for “contains” there is separate “name” field)
- Query by merchant rules?

## Technical Implementation: Backend

- DynamoDB:
  - ⚠️NEW: `card-templates-CardTemplates`
    - Add changeStream handler to route changes to `card-templates` service
  - `Cards`
    - Add change stream handler to route changes to `cards` service CDC handler.
- Lambda Apps:
  - ⚠️NEW: `card-templates`:
    - handlers:
      - `cdc/`: Change Data Capture for `CardTemplates` dynamodb
        - input: change stream from `CardTemplates` dynamodb
        - output: `cid-{env}-cdc-cardtemplates`
      - `service/`: REST API
        - [See implementation section of this document](https://www.notion.so/RFC-Advanced-Card-Controls-15366dcb7f0e80809435c3de2eb7847c?pvs=21).
      - `template-changed/`: Respond to SQS `cid-{env}-cardtemplates-cardtemplate-changed`
        - Load list of cards for relevant template, and submit messages for each card to `card-templateChanged`
        - If list of cards associated with the template has changed, push bulk updates to `cards` service (adding/removing templates as appropriate)
  - `cards`
    - ⚠️ Reorganize code directory (see recent organization of `users` service and “[Conventions](https://www.notion.so/RFC-Advanced-Card-Controls-15366dcb7f0e80809435c3de2eb7847c?pvs=21)” section above):
      - Move existing code into `service/` subdirectory
      - Create new `handlers` subfolders for sub-services:
        - `cdc/`: Change Data Capture for `Cards` dynamodb
          - input: change stream from `Cards` dynamodb
          - output: SNS messages to `cid-{env}-cdc-cards` with delta of changes
        - `sqs/cardsTemplateChanged.ts`: Respond to SQS `cid-{env}-cards-template-changed`
          - _Similar behavior to the existing REST handler for `PUT /v3.0/{cardID}/limit`_
          - ⚠️ *Beware of cards that are still being provisioned, which requires a slightly different workflow.*
          - Load latest template config (or default config for non-template card)
          - Call Corpay APIs to update card with template values
        - `sqs/cardsCardTemplateChanged.ts`: Respond to SQS `cid-{env}-cards-cardtemplate-changed`
          - Submits a new message to SQS `cid-{env}-cards-template-changed` for each card associated with the changed template.
    - ⚠️ NEW: REST APIs:
      - bulk apply template to cards
        - Write changes `Cards` table. Stream handler will take it from there.
      - apply/remove template from card
        - Write local changes `Cards` table. Stream handler will take it from there.
  - SNS:
    - ⚠️ New: `cid-{env}-cdc-cardtemplates.fifo`
      - Fifo to prevent parallel execution delivering messages out of order to downstream SQS that need changes to be in order.
      - Contains deltas for changes to the `CardTemplates` dynamoDB table
    - ⚠️ New: `cid-{env}-cdc-cards.fifo`
      - Contains deltas for changes to the `Cards` dynamoDB table
  - SQS:
    - To protect against out-of-order lambda processing and allow for higher throughput, these can be standard (not fifo) queues if handlers are written to always load the latest data from dynamodb rather than any deltas that might be provided in the message itself.
    - ⚠️ New: `cid-{env}-cards-template-changed`
      - Standard queue
      - SNS→SQS routed from `cid-{env}-cdc-cards` filtering only for changes to `templateID`
    - ⚠️ New: `cid-{env}-cards-cardtemplate-changed`
      - Standard queue
      - SNS→SQS routed from `cid-{env}-cdc-cardtemplates`

![card-template-flow.excalidraw.svg](images/card-template-flow.excalidraw.svg)
