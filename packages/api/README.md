# @core/api

## What is it for?

The library allows services to implement generic api functions. It contains the following:

- filter/sort methods on GET /collection endpoints.

## Usage

The package provides next functions: `performFilterAndSort`, `performFilterAndSortOnExpenses`, `filterGetRangesArray`, `filterGetEqualsArray`, `filterGetContainsArray`, `filterGetPropertyArray`.

### List of operations for using filter:

- `eq` equal to,
- `neq` not equal to,
- `gt` greater than,
- `lt` less than,
- `gte` greater than equal to,
- `lte` less than equal to,
- `regex` contains regular expression,
- `range` is in range,
- `contains` contains a substring.
