# @core/tmcs

This package contains client libraries for our travel management partners:

- Spotnana
  - Docs: https://apis.spotnana.com/api/version2.html
  - Swagger: https://apis.spotnana.com/api-docs/v2

## Generating Spotnana Interfaces

User-friendly Spotnana API docs:

- https://apis.spotnana.com/api/version2.html

After some comparison with [other tools](#other-tools-considered), it looks like
[swagger-typescript-api](https://github.com/acacode/swagger-typescript-api) is the best option right now.

To update the definitions, run the following commands from this folder:

```
# Download the latest swagger
curl https://apis.spotnana.com/api-docs/v2 > src/tmcs/spotnana/swagger.json
# Convert it, but exclude the auto-generated client (we have our own)
npx swagger-typescript-api -p src/tmcs/spotnana/swagger.json -n src/tmcs/spotnana/swaggerTypes.ts --no-client --extract-enums --route-types
```

### Other tools considered

- [openapi-generator](https://github.com/OpenAPITools/openapi-generator)
  - Tried both `typescript-node` and `typescript-axios` but these both generate a huge (~800k)
    amount of client-api code and there doesn't seem to be a way to just generate simple
    interfaces.
- [typeconv](https://github.com/grantila/typeconv/)
  - Sounds promising (and actively maintained) but doesn't run.
  - Maybe only compatible with OpenApi v3?
