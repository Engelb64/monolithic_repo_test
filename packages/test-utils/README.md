# @core/test-utils

Utilities and classes to help manage our unit tests.

## Building fake-data json files

Converts `service-exports/.../airportCodes.json` from key/value list into a more
straightforward array better suited for faker:

```bash
jq 'to_entries | map(.value + {code: .key}) ' \
  ../service-exports/src/travel/airportCodes.json \
  > src/fake/airports.json
```

Extract the airline info from `service-exports/.../indexed_airlines.json`:

```bash
jq '.airlines' \
  ../service-exports/src/travel/indexed_airlines.json \
  > src/fake/airlines.json
```
