<pre>
  /$$$$$$   /$$$$$$  /$$$$$$$  /$$$$$$$$
 /$$__  $$ /$$__  $$| $$__  $$| $$_____/
| $$  \__/| $$  \ $$| $$  \ $$| $$
| $$      | $$  | $$| $$$$$$$/| $$$$$
| $$      | $$  | $$| $$__  $$| $$__/
| $$    $$| $$  | $$| $$  \ $$| $$
|  $$$$$$/|  $$$$$$/| $$  | $$| $$$$$$$$
 \______/  \______/ |__/  |__/|________/
</pre>

[![codecov](https://codecov.io/gh/touchstone-id/core/graph/badge.svg?token=V12NELBWSZ)](https://codecov.io/gh/touchstone-id/core)

# Core Engineering Monorepo Overview

Welcome to the Core Engineering Monorepo, a unified codebase housing all related components. We've streamlined our development process by migrating code from several repositories into this centralized hub. You can still view the original repositories:

- Center Suite Clients: [GitHub Repository](https://github.com/touchstone-id/center-suite-clients)
- Cloud Libs: [GitHub Repository](https://github.com/touchstone-id/cloud-libs)
- Cloud Backend: [GitHub Repository](https://github.com/touchstone-id/cloud)

[Further information about the technology stack is available here](./docs/tech-stack.md)

## Setup

> [!IMPORTANT]
> The preferred development environment for Center's Gen 2 product is MacOS.
> You are on your own if you attempt to use other platforms for development.

## Prerequisites

- Install the Xcode Command Line Tools. Open a terminal and type the following:
  ```sh
  xcode-select --install
  ```
- [Configure the Amex HTTP Proxy](https://github.aexp.com/pages/amex-eng/amexway/docs/paved-roads/getting-started/cold-start#proxy)
- [Configure homebrew](https://enterprise-confluence.aexp.com/confluence/pages/viewpage.action?spaceKey=ECCS&title=Homebrew+-+Pre-requisites+for+Mac+Self-service+users)

### Fork the Center github repositories

- Our process for creating pull requests will require creating a fork, and making a PR from the fork to the main repo.
- There will be one `main` branch in the repo, all other branch will be done through your personal fork.
- [Further instructions and information on the why and how is available here.](./docs/forking.md)

### Preparing Your Environment

Once you have created and cloned your fork, follow the setup instructions:

- [Developer Setup Instructions](./docs/dev-setup.md)

## Development

### Initial Setup

#### Install Dependencies

```sh
pnpm i
```

#### Remote Caching (Optional, but recommended)

Remote caching can considerably improve rebuild times. This works by sharing cache across the entire team. If one team member built a package or app, and you have the same code and haven't yet ran it, Remote Caching can provide the benefits of the first developer's cache to speed up your build

- Accept invite to Vercel
- Create account (select Hobby)
- Join Center team
- Run at repo root `pnpm turbo:login`
  - Your browser will open, and you will be asked to confirm
- Run at repo root `pnpm turbo:link`
  - Answer `y` to enable Remote Caching
  - Choose `Center` for the scope to associate

#### Launching the Application

In development mode, SST creates an isolated environment, differing from deployment mode mainly in live lambdas and local UI applications.

_Note: Initial run will take a few minutes due to cloudfront certs and full stack deploy._

- Live Lambdas: Facilitates quick code iteration without deployment. Simply edit, save, and witness the changes.
- UI Applications: Run locally without deployment to S3/CloudFront. Navigate to the app directory (e.g., `apps/rte`) and start the front end to bind environment variables specific to your SST deployment.

```sh
pnpm dev
```

### Development Tools

#### Testing

Utilize `vitest` for testing and code coverage. During CI, coverage reports are uploaded to [Codecov](https://codecov.io/gh/touchstone-id/core) for quality control.

```sh
pnpm test
```

#### Linting

Lint all files using our standard configurations. Configured to auto-fix issues on save in VSCode.

```sh
pnpm lint
```

#### Type Checking

Typecheck all files using our standard tsconfig. This will run tsc with no emit.

```sh
pnpm typecheck
```

#### Formatting

Perform a format-check on all files to adhere to our standard configurations. Configured to auto format on save in VSCode.

```sh
pnpm format
```

If you wish to format all files, run:

```sh
pnpm format --check
```

#### Syncing Package Versions

Synchronize package versions across the repo to minimize installation times and complexity.

```sh
pnpm package-sync
```

#### Deploying to Production

Deploy all stacks outside of development mode, which includes web applications and disables live lambda benefits. This is crucial for full-scale cloud testing of your code and infrastructure.

```sh
pnpm run deploy
```

#### Building Docker Containers

Must have docker installed and running!

```sh
pnpm run build:docker
```

#### Pushing Docker Containers

```sh
pnpm run push:docker
```

### Kubernetes Developer Setup

You will need to authenticate with the Kubernetes cluster to run deployments locally to dev/stage. You can do this by running the following command.

cid-dev-facing-2022 is the name of the dev/stage cluster
this will create a ~/.kube/config file that will allow you to interact with the cluster

```sh
aws eks update-kubeconfig --region us-west-2 --name core-k8s-stage
```

#### AWS Docker Registry

Must be authenticated every 24 hours but you can add this to your bash profile to make it easier.

```sh
aws ecr get-login-password --region us-west-2 | docker login -u AWS https://563373298995.dkr.ecr.us-west-2.amazonaws.com --password-stdin
```
"# amex" 
"# amex" 
