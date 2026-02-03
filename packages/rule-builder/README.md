# @core/rule-builder

Utilities and classes to manage our rules creation.

Within our project for creating rules we use operators `daysAfter`, `daysWithin`, `exists`, `notExists`, `eq`, `neq`, `gt`, `gte`, `length`, `lt`, `lte`, `of`, `nof`, `startsWith`, `regex`, `includes`, `notIncludes`, `containsEntry`, `notContainsEntry` and logical operators `and`, `or`.

Web client also uses `generateFieldRule`, `generateApprovalRule`, `generateTravelPolicy` and `generateMerchantRule` for building corresponding rules.
