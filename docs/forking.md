# Forking

To support our efforts to move to Continuous Deployment, we will also need to Continuously Integrate our code. The git practice of Trunk Based Development works well to ensure code is integrated often, and moving to forking bolsters the effort to do Trunk Based Development.

### Trunk Based Development

- Continuous Integration (CI) entails the frequent integration of code written by team members. The more frequent the integration, the better, as this practice helps identify and resolve issues where one developer's changes inadvertently disrupt another developer's work, minimizing the chances of such problems lingering unnoticed for an extended period. The continuous merging of code enables rapid feedback, facilitating the prompt resolution of conflicts.

- To foster a continuously integrated environment, we will adopt a Git practice known as Trunk Based Development. This approach involves regularly merging small changes into a singular main branch, maintaining a clean repository without the proliferation of unnecessary branches. Each pull request (PR) will undergo a series of CI checks, encompassing linting, testing, typechecking, and other relevant assessments. Once a PR successfully passes all tests and garners necessary approvals, it should be merged and will subsequently undergo automatic deployment.

- In the realm of continuous integration and deployment, maintaining a meticulous record of the changes ushered into production is of paramount importance. A streamlined approach involving a solitary main branch, characterized by atomic commits and devoid of the clutter stemming from numerous extraneous branches, each with its unique developmental history, serves to considerably enhance the challenge of pinpointing the specific changes responsible for any encountered issues. Ultimately, what reaches the production environment takes precedence, and our foremost objective is to ensure a clean and readable record.

- For a more in-depth exploration of the benefits associated with Trunk Based Development, refer to this [resource](https://www.atlassian.com/continuous-delivery/continuous-integration/trunk-based-development).

### Forking

- To maintain a clean repo with only the trunk branch (`main`) and no additional branches, developers will be required to fork the repo. Each developer will pull from the main repo, make their changes, push them to their fork, and then submit a PR from their fork back to the main repo's trunk branch. This approach allows developers the flexibility to manage their individual forks as they see fit.

- Each PR will be automatically kept up to date with the main branch. When a PR is ready to be merged, the commits will be squashed upon merge. This ensures the creation of a single atomic commit that is easily comprehensible, resulting in a commit history that is straightforward to navigate and scroll through.

#### How to manage forks (GUI)

- A git GUI client can make working with git and forks a lot easier. For these steps, we will use GitKraken as an example.
- After you've forked the repo, GitKraken will often auto detect the fork.
  <br />![Add](./images/add-fork.png)
- If the fork doesn't show automatically, click Plus Button, and select the fork from the dropdown
  - This is also how you would add someone else's fork if you need to collaborate with another developer
    <br />![Add From List](./images/add-from-list.png)
- When the fork is added, you will see it on the side nav.
  <br />![Fork Added](./images/fork-added.png)
- To get the latest from the main repo, just need to double click the main branch
  <br />![Latest](./images/latest-from-main.png)
- When pushing, you will be prompted to select the fork to push to. Just select your fork
  <br />![Push](./images/push-branch-to-fork.png)

#### How to manage forks (terminal)

- After cloning, the main repo should be named `origin`. To confirm run `git remote -v`
  - You can further ensure you never accidentally push to this remote by disabling its push URL:
    - `git remote set-url --push origin NONE`
- Fork the repo using github, and grab the repo URL (e.g `https://github.com:MyGithubUsername/core.git`)
- Add the remote with any name of your choosing. (e.g `my-fork`)
  - `git remote add my-fork https://github.com:MyGithubUsername/core.git`
- Optionally (but recommended)...
  - make your fork the default push target:
    - `git config remote.pushDefault my-fork`
  - make your fork the default checkout target:
    - `git config checkout.defaultRemote my-fork`

Ideally, this should leave you with a `main` branch tracking `origin` with any new branches created from it being pushed to your fork so they can

#### Misconceptions

- What if people leave, they will still have their fork even after removing them from the touchstone-id org.
  - When a dev's access is removed from an repo, their fork will also be removed. There are no issues here.
- I will now have to manage my fork to keep it up to date.
  - You do not need to keep your fork up to date with main. Think of your fork as just private branches. Your fork's main branch can stay as far behind or up to date as you want. You can even delete your main branch if you want.
- It'll be hard to collaborate with others.
  - Adding forks, even forks you don't own is the exact same process as adding your own fork. Just add it as a remote, and you can now pull those branches from anyone's fork just as easily.
