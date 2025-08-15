---
sidebar_position: 1
description: Center pull request best practices.
---

# Pull Requests & Forks

## Creating Pull Requests

### Branch naming

Branch names should start with fix, chore, or feat followed by a brief description `fix/login-flow`, `feat/sign-up`

### Title

Pull request titles should include the ticket number in brackets like, `[COR-123] Add QBO Integration`. Never attach more than one ticket per PR unless they are closely related.

### Description

Descriptions should be concise so developers can quickly understand your PR while also providing sufficient context for a reviewer that may not be familiar with that part of the codebase. Cover **what** your PR is doing, **why** it's needed (if not obvious) as well as _how_ you are accomplishing it. For UI related PRs that change visual behavior, include a screenshot, GIF, or screen recording of the changes.

<details>
  <summary><b>Example PR Description</b></summary>

This PR implements a comprehensive user authentication system with login, registration, and password recovery functionality. The implementation follows OAuth 2.0 standards for secure authentication flow and integrates with our existing user database. Profile management features allow users to update personal information and manage notification preferences. These changes significantly improve security posture while maintaining a seamless user experience.

- Implemented JWT token-based authentication with configurable expiration and refresh mechanisms.
- Created RESTful API endpoints for user registration, login, logout, and password reset workflows.
- Added form validation using client-side regex patterns and server-side verification to prevent injection attacks.
- Integrated with existing PostgreSQL database using prepared statements to prevent SQL injection vulnerabilities.
- Implemented user profile management screens with responsive design for both mobile and desktop views.
</details>

### Fill out all required sections of your team's pull request template

This ensures sufficient context has been provided and establishes consistency across pull requests.

### Get feedback early

For features that introduce new patterns or are especially complex, consider receiving early feedback through either an RFC, team discussion or through a partially implemented draft PR. This avoids running into push back on large already implemented features. Reviews should primarily be an additional quality assurance check, not a place to discuss larger implementation or design decisions.

### Annotate code where appropriate

For code changes that are especially complex or require additional context, consider commenting directly on those lines of code to add clarity.

### Write Small and appropriately scoped PRs

Smaller pull requests are easier and faster to review and merge, leave less room to introduce bugs, and provide a clearer history of changes. Conversely, opening too many small pull requests for related changes can create unnecessary noise and bog down team velocity. Aim for a balanced approach by grouping related changes that accomplish a single logical feature or fix while keeping the total diff manageable for reviewers.

##### Break up pull requests into smaller functional changes

If tasked with implementing an authentication flow, consider breaking up pull requests into login, logout and sign-up instead of doing them all at once.

##### Scope pull requests to a specific feature or bug ticket

Avoid creating a "kitchen sink" PR that include un-related changes. This almost always means having one ticket per pull request. This facilitates easier to review pull requests, more accurate bug fix validation and easier reverting of commits should there be a breaking change.

### Request reviews from recent authors

Consider reaching out to the developer(s) that were responsible for the feature or code that your are touching. This is a courtesy to prior authors and may lead to a better understanding of why and how that feature was implemented.

### Respond to all suggestions and comments

Responding to all review suggestions, questions or concerns prior to merge shows that you value your reviewer's time and opinion.

### Address pull request feedback with new commits

Add review-requested code changes as new commits rather than modifying existing ones. This creates a clear change history that makes it easier for reviewers to track and understand your modifications. Avoid rebasing and force pushing addressed feedback.

## Reviewing pull requests

### Setup up the Github slack bot

[Install the GitHub Slack bot](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-your-membership-in-organizations/managing-your-scheduled-reminders) and setup "real-time alerts" to receive notifications when you're assigned as a reviewer, have merge conflicts, are mentioned in comments, and more. You can customize notification preferences to suit your workflow. These timely alerts improve team collaboration, maintain awareness of important changes, and prevent pull requests from being forgotten or delayed.

### Green lighting pull requests

Only approve a pull request if you've conducted a thorough review. Rubber-stamping PRs without meaningful consideration undermines the review process and signals to other team members that their input isn't necessary.

### Incorporate reviewing pull requests into your daily development flow

Reviewing pull requests should be factored into your daily routine to help increase team velocity and to reduce the noise of developers needing to ping channels or team members directly. Consider reviewing a handful of pull requests at a certain time every day. Pull requests should not go un-reviewed for more than 24 hours. If the pull request is sufficiently complex or large to necessitate a long review time, consider leaving a comment that a review is in process.

### Review your own pull request first

_Always_ build, test, and review your own pull request before asking others to do so. This shows a level of respect for your colleagues time and will allow you to catch typos and errors before others are requested to review.

### Review in your code editor

Review pull requests in your code editor rather than the web interface. This allows you to verify that your suggested changes are valid by checking for type errors, syntax issues, and linting problems before submitting your review. Many code editors offer [built in code reviewing](https://marketplace.visualstudio.com/items?itemName=GitHub.vscode-pull-request-github) features that can greatly streamline the process. Alternatively, you can also use the [github cli to checkout pull requests](https://cli.github.com/manual/gh_pr_checkout).

### Providing feedback

When giving feedback on a pull request, adopt a constructive mindset and try to use positive language. Whenever possible, add your suggested code change with the [`add a suggestion`](https://www.youtube.com/watch?v=rCARUlE2C0M) feature in GitHub for added clarification. Suggest solutions rather than just identify problems. Always embrace a ["Most Generous Interpretation"](https://medium.com/@wondermares/how-to-embrace-mgi-the-most-generous-interpretation-in-your-daily-life-7a627656032c) (MGI) mindset when both giving and receiving feedback, that is, always assume people have the best intentions and are working towards the same goal.

- ✅ Good
  - Say "I suggest"
  - "You could improve X by doing Y."
- ❌ Avoid
  - "Do this"
  - "This is just wrong, why don't you do Z?"

:::tip
Always look for opportunities to acknowledge good work and positive qualities of a pull request (no matter how small) in addition to providing feedback.
:::

### Code suggestions should not lead to additional errors

Code suggestions should _never_ lead to additional type, lint or compile errors. To avoid this, make sure to locally checkout the pull request and test your suggested changes in your code editor first. VSCode and Cursor provide excellent tools for reviewing pull requests within the editor itself.

### Stay within scope

Limit code comments and suggestions to just the code that is changed or added in the pull request. While asking questions about related code is acceptable, avoid requesting unrelated fixes or refactoring that would expand beyond the pull requests original scope. If you notice a broader issue unrelated to the pull request, create a tech debt ticket to be tackled in the future.

### Nitpicks

##### Definition

> **nit·pick**<br />
> /ˈnitˌpik/<br /> _verb_<br />
> find or point out minor faults in a fussy or pedantic way.

While the classical definition of a nitpick refers to the fussy or pedantic nature of the comment, in a complex code base this can be a useful tool in controlling complexity.

Here's how to write nitpicks without offending the author.

##### Nitpicking

Prefix your comment with, `Nit:`. This immediately lets the author know your comment is non-blocking and a minor suggestion.

Always give a recommendation, and not a command. Nitpicks are _always_ subjective. Typically a matter of preference or style and the communication should be indicative of that. Nitpicks are non-blocking suggestions and should not prevent a pull request from receiving an approval.

Below is an example of a good nitpick:

![Nit: I'd recommend renaming this function, to clearly document the input and output.](pull-requests-nit-example.webp)

### When to block pull requests and request changes

What are good reasons to block a pull request?

- Security issues
- Product issues
- Clearly established convention or style guide violation
- Unrelated changes in the same PR
- Bugs

When you block a PR make sure you clearly communicate why you are blocking it. Be sure to offer suggestions, both written and in code. Be ready to have constructive conversation with the author about the proposed changes.

### PR disagreements

Prefer direct communication, Slack or Zoom to resolve conversations on a PR.

#### Why?

- Feedback will be faster.
- Verbal communication leads to fewer misunderstandings.
- 10 minutes of verbal communication is a much more thorough review than a few back and forth GitHub comments.
- Direct conversation prevents constant context switching between other work and checking the PR comment section.

If there is a team resolution to a disagreement, consider solidifying it with a lint rule (best) or adding it to developer documentation.

### Do not merge pull requests other than your own

Even if a PR has passed all CI checks and has two reviews, wait for the author of the pull request to merge their own PR.

### Working with forks

## Syncing

1. First fetch changes from upstream.

```sh
git fetch upstream
```

2. Check out your local fork's default branch (this should be `main`).

```sh
git checkout main
```

3. Merge the changes from the upstream branch with your default branch (`main`).

```sh
git merge upstream/main
> Updating a422352..5fdff0f
> Fast-forward
>  README                    |    9 -------
>  README.md                 |    7 ++++++
>  2 files changed, 7 insertions(+), 9 deletions(-)
>  delete mode 100644 README
>  create mode 100644 README.md
```

### Establishing more granular CODEOWNERS

For features that are particularly business critical or require unique context, consider adding yourself and others to CODEOWNERS for that respective file or folder.
