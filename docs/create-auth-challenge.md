# Create auth challenge lambda function (create-auth-challenge)

This document is placed just to state that there is a lambda function called "create-auth-challenge" in AWS. The code has not been maintained from our repository, and there was a completely outdated version [here](https://github.com/touchstone-id/se-aws-infrastructure/blob/develop/global/Cognito/lambda-triggers/create-auth-challenge/index.js).

The code is kept in [this folder](https://github.com/touchstone-id/core/blob/main/docs/create-auth-challenge), as a reference. This implies a technical debt: to move this into a proper lambda function into `apps` folder and keep it also with automated scripts for CI/CD.

Notice that the code version kept into the repo is not exactly the same as the one that is live; some parts were refactored (to match a lambda that would work with env variables, which are different from prod vs stage), and the sensitive data was removed. Also, given that the live version might be modified in the future, the recomendation is to update this repo version accordingly for consistency.
