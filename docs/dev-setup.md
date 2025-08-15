# Developer Setup Instructions

> [!TIP]
> Before running any of the `brew` commands, make sure you have run the "Make Me
> Admin" command in Self Service. Without this, homebrew may be unable to
> properly link the files it installs, but may not actually warn you about it.

> [!NOTE]
> You may see ITPR errors/warnings when installing files with `brew` but it
> should be safe to ignore these for any applications covered by this document.

## Editor

### Visual Studio Code

We recommend using [Visual Studio Code](https://code.visualstudio.com/). You may
use other Amex-approved IDEs but they aren't primarily supported by Center.

Use the Self Service app to install the latest supported version.

#### Recommended Extensions

The first time you open a Center repository with vscode, it will prompt you to
install the recommended extensions. If you've already dismissed the prompt
without installing them, you can show them in the extension tab by pressing
`⌘⇧P` and invoking the command for `Extensions: Show Recommended Extensions`.

## Docker

Install Docker Desktop via the Self Service app.

Follow the official instructions to configure the Amex
[docker root certificate authority](https://github.aexp.com/pages/amex-eng/amexway/docs/paved-roads/web/development-environment#root-certificate-authority)

## Node

> [!WARNING]
> Do not install Node directly! Instead, use [`nvm`](https://github.com/nvm-sh/nvm?tab=readme-ov-file#intro).

Install `nvm` using homebrew:

```sh
brew install nvm
```

Once complete, add the recommended configuration to your shell profile.

The rest of the commands will need to be run from the source code root for both
`core` and `groot` repositories:

```sh
cd /path-you-cloned-your-fork-of-core-or-groot/
```

Use `nvm` to install the repository's preferred version of Node:

```sh
nvm install
```

Once completed run the following to use the Node build you just installed.

```sh
nvm use
```

> [!TIP]
> Configure your shell to automatically run `nvm use`:
>
> - [nvm provides instructions for bash, zsh, and fish](https://github.com/nvm-sh/nvm?tab=readme-ov-file#calling-nvm-use-automatically-in-a-directory-with-a-nvmrc-file)
> - tools like [direnv](https://direnv.net/) will also work

We use `pnpm` to manage our Node packages. _Do not install this with `brew`_,
instead use `npm` to install it globally into the version of Node used by this
repository:

```sh
npm install -g pnpm
```

You can now run `pnpm` to install all of our package dependencies:

```sh
pnpm i
```

## AWS

First, let's install the AWS CLI.

```sh
brew install awscli
```

Once this is done, [follow these detailed AWS SSO instructions](./aws-sso.md)
to learn how to set up and use the `aws sso` command.

## Doppler

> [!WARNING]
> FIXME. This section is still under construction.

We use [Doppler](https://docs.doppler.com/docs/start) to manage secrets and
inject them into our environment.

Install Doppler using homebrew:

```sh
brew install gnupg
brew install doppler
```

Note:

In the repository root, run the command and follow the prompts to use the
default configuration. _We do not use SSO for Doppler, so you will need to log
in with a personal account (usually your Center/Amex email address)_

```sh
doppler login
doppler setup
```

## Remote Caching

> [!WARNING]
> FIXME. This section is still under construction and needs to be updated for
> Amex laptops:

Remote caching can considerably improve rebuild times. This works by sharing
cache across the entire team. If one team member built a package or app, and you
have the same code and haven't yet ran it, Remote Caching can provide the
benefits of the first developer's cache to speed up your build

- Accept invite to Vercel
- Create account (select Hobby)
- Join Center team
- Run at repo root `pnpm turbo:login`
  - Your browser will open, and you will be asked to confirm
- Run at repo root `pnpm turbo:link`
  - Answer `y` to enable Remote Caching
  - Choose `Center` for the scope to associate

### Pulumi Developer Setup

While we transition services to SST you will need to run a separate command to
spin up all the backend apis.

First you must create a `.env` file. In there add your assigned stage. Here is
is an example.

```sh
PULUMI_STAGE=f1
```

You must also create a `prod-developer-admin` profile either manually or through
[`aws sso configure`](./aws-sso.md).

You will also need to add the pulumi CLI tool. For Mac, you can use homebrew

```sh
brew install pulumi/tap/pulumi
```

After installing the CLI, you will need to create a Personal Access Token in Pulumi.
Log in to Pulumi from Okta, click your user avatar, and select Personal Access Tokens.
Add the access token to your `.env`.

```sh
PULUMI_ACCESS_TOKEN=pul_*****************
```

From the repo root, login to pulumi.

```sh
pulumi login
```

Finally, make sure you set center as the default org

```sh
pulumi org set-default center
```

#### Running Services

Once you have done the setup step above then simply from the root run the
following command.

```sh
pnpm dev:pulumi
```

This will build all the pulumi services and deploy them to said stage.

#### Debugging Failed ARN References When Changing Service Names

In certain cases, you may wish to validate that changes to the references
between your deployed services are updated to match changes you made,
particularly when changing the names of different services. To refresh deployed
services, navigate to the `pulumi/` directory for the service whose name you
changed run the following command:

```sh
doppler run pnpm pulumi refresh
```

This will run the refresh command with the appropriate env variables in context,
which you can then use to see what changes are needed, if any, to refresh pulumi
references to services whose names changed.

### Kubernetes Developer Setup

You will need to authenticate with the Kubernetes cluster to run deployments
locally to stage. You can do this by running the following command create a
`~/.kube/config` file that will allow you to interact with the stage cluster:

```sh
aws eks update-kubeconfig --region us-west-2 --name core-k8s-stage
```
