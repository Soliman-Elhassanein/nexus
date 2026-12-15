# my-learning-framework
Personal learning framework with a LearnHarness integration and an independent learning server.

## Project documents

- [Learning principles](PRINCIPLES.md)
- [Implementation plan](PLAN.md)
- [Architecture](ARCHITECTURE.md)

## Contributing

Start with a GitHub issue, work on a dedicated branch and open a linked pull request. Never commit or push directly to `main`. See [AGENTS.md](AGENTS.md) for the workflow.

Enable the local guards in each clone with `git config --local core.hooksPath .githooks`. These hooks block ordinary commits and pushes to `main` in that clone. They do not protect the remote or enforce issue links.
