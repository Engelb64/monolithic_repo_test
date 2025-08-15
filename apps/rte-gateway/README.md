# @core/rte-gateway

Appsync configuration and templates for graphql.

## How To

See https://docs.aws.amazon.com/appsync/latest/devguide/resolver-mapping-template-reference-programming-guide.html

Please be aware that not every velocity template command is supported. However, we have specifically coded our own
workaround for the following, which you can find/update in `stacks/rte-gateway/resolvers.ts`

- `#parse( "file stored in rte-gateway/utils/ directory" )`
