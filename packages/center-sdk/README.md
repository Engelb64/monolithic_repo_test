# @core/center-sdk

This package serves as storage for client APIs to access various Center micro-services.

Currently client code is hand written, until we find a way to utilize one of the various auto-generation tools like:

- OpenAPI Generator (https://github.com/OpenAPITools/openapi-generator) (replaces Swagger Codegen)
- AutoRest (https://medium.com/@aevitas/how-to-automatically-generate-clients-for-your-restful-api-fa34a6b408ff)
- NSwag (https://medium.com/@nuno.caneco/dont-write-your-web-api-client-code-6f1dd36263b5)
- etc.

Each subfolder in `src` represents client code to access one specific service, e.g.:

- Expenses
- Jobs
- Users

Feel free to add more services and missing methods to existing services.

**Lost and forgotten power of XML/JSON-RPC, SOAP and WCF is coming back!**
