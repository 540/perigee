---
predictable: areas
---

# Areas

- **Workflow Loader**: Finds, parses, and resolves a Claude Code workflow script and its configuration before it runs.
  - **Config**: Reads and validates the project and workflow settings that control how runs behave.
  - **Workflow Resolution**: Figures out the concrete steps, agents, and files a workflow refers to before execution starts.
- **Runtime**: Runs a loaded workflow end to end, driving agents through its steps.
  - **Execution**: Carries out a single run of a workflow from start to finish.
  - **Concurrency and Budget**: Limits how many agents run at once and how much work or spend a run is allowed to use.
  - **Agent Routes**: Loads the routes file and picks the backend and the model of each agent from its rules.
  - **Failure Handling**: Decides what happens to a run when a step or agent fails.
- **Backends**: Connects the runtime to the actual coding agent tools that do the work.
  - **Claude CLI Backend**: Runs workflow agents through the Claude Code command line tool.
  - **Codex CLI Backend**: Runs workflow agents through the Codex command line tool.
  - **Opencode CLI Backend**: Runs workflow agents through the Opencode command line tool, including handling rate limits.
  - **Exec Backend**: Runs the sh block of a prompt directly, with no model, for an agent that an exec rule of the routes file matches.
  - **Agent Definitions**: Describes what an agent is and what it is allowed to do within a workflow run.
- **Journal**: Records what happened during a run so it can be inspected or picked up again later.
  - **Run Directory**: Stores each run's files, logs, and state on disk in its own folder.
  - **Resume**: Lets an interrupted or past run continue from where its journal left off.
- **Differential**: Compares two runs or outputs to show what changed between them.
- **Command Line Interface**: The commands a person types to start, list, watch, and inspect workflow runs.
  - **Run Launcher**: The main command that kicks off a workflow run from the terminal.
  - **Run Listing**: Shows the runs that have been started and their current status.
  - **Run Watching**: Follows a run's progress live as it executes.
- **Testing Fakes**: Stand-in versions of Claude, Codex, Opencode, and git used to test workflows without calling the real tools.
- **Antigravity CLI Backend**
