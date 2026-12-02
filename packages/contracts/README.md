# @hireflow/contracts

`openapi.yaml` is the single API contract for HireFlow ATS. The Express API serves it at
`/api/v1/docs` (Swagger UI) and `/api/v1/openapi.json`; the React web app and the Android app
implement their clients against it.

```bash
pnpm --filter @hireflow/contracts lint   # parse, resolve every $ref, check operations
```

Change the contract and the implementation together, in the same pull request.
