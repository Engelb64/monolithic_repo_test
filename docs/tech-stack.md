# Technology Stack

## Built Using SST (Serverless Stack)

Our project harnesses the power of [SST](https://sst.dev/) for deploying full-stack applications on AWS. SST stands out for several reasons:

- It simplifies the definition and association of AWS resources, minimizing boilerplate code.
- It supports deployment in namespaced environments, including unique preview environments for each Pull Request.
- Live Lambda functionality enhances the development experience, allowing for local debugging and testing with bidirectional interactions with remote AWS resources.
- SST Console, a web-based interface, facilitates API invocations, query making, log viewing, etc., during local development.

## Languages and Runtimes

- Node.js (see [`.nvmrc`](../.nvmrc) for specific version)
- TypeScript (version 5 or higher)

Our Infrastructure as Code (IAC) is crafted in TypeScript, utilizing the TypeScript variant of AWS-CDK, consistent with SST's framework.
