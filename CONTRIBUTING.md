# Contributing to ImprovedTube

Thank you for your interest in contributing to ImprovedTube! Every contribution, whether it is a bug report, feature suggestion, documentation improvement, or code change, is appreciated.

## 1. Before You Start

- Read the [Developer Documentation](DEVELOPER.md).
- Review the [Code of Conduct](CODE_OF_CONDUCT.md).
- Check the [Contributing Wiki](https://github.com/code-charity/youtube/wiki/Contributing).
- Search existing issues and pull requests to avoid duplicate work.

## 2. Find an Issue

You can contribute by:

- Fixing an existing bug.
- Implementing an approved feature.
- Improving documentation.
- Adding or improving tests.
- Reporting reproducible problems.

Browse the [open issues](https://github.com/code-charity/youtube/issues) and check the pinned issues and discussions.

For substantial changes, discuss your proposed approach in the relevant issue before starting work.

## 3. Fork and Clone

1. Fork the repository on GitHub.
2. Clone your fork:

       git clone https://github.com/YOUR-USERNAME/youtube.git
       cd youtube

3. Add the original repository as the upstream remote:

       git remote add upstream https://github.com/code-charity/youtube.git

Replace `YOUR-USERNAME` with your GitHub username.

## 4. Create a Branch

Create a separate branch for each issue or feature:

    git checkout -b fix/short-description

Use a descriptive branch name that explains the purpose of your change.

## 5. Set Up the Project

Install the project dependencies:

    npm install

Make sure you have Node.js and npm installed before running this command.

## 6. Make Your Changes

- Keep changes focused on the issue being addressed.
- Follow the existing project structure and coding style.
- Reuse existing functionality where appropriate.
- Avoid unrelated changes.
- Add or update tests when appropriate.
- Update documentation when your changes affect existing behavior or instructions.

## 7. Test Your Changes

Before submitting a pull request, run:

    npm test
    npm run lint

Check that your changes do not introduce new test failures or lint errors.

When applicable, also test the extension manually in a supported browser.

## 8. Commit Your Changes

Use a clear and descriptive commit message that explains the purpose of your changes.

Recommended format:

`<type>: <short description>`

Common types:

- `Fix`: Bug fixes
- `Feat`: New features
- `Docs`: Documentation changes
- `Test`: Test changes
- `Refactor`: Code improvements without behavior changes

Example:

```bash
git add .
git commit -m "Docs: add developer setup instructions"
```

Avoid including unrelated files in your commit. Review your changes with `git status` before committing.

## 9. Push and Open a Pull Request

Push your branch to your fork on GitHub:

```bash
git push -u origin <your-branch-name>
```

Then:

1. Open your fork on GitHub.
2. Select your feature branch.
3. Click **Compare & pull request**.
4. Set the base repository to `code-charity/youtube` and the base branch to the project's target branch.
5. Write a clear PR title and description.
6. Submit your pull request for review.

Keep your pull request focused on one issue or feature.

## 10. Keep Your Branch Updated

To bring your fork up to date with the original repository:

    git fetch upstream
    git merge upstream/master

Check the repository's current default branch if it differs from `master`.

## 11. Questions and Support

If you need help:

- Visit the [Contributing Wiki](https://github.com/code-charity/youtube/wiki/Contributing).
- Check existing [issues](https://github.com/code-charity/youtube/issues).
- Review relevant [discussions](https://github.com/code-charity/youtube/discussions).

Thank you for helping make ImprovedTube better!
