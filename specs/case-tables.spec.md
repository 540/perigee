---
predictable: spec
---
# Case tables

<!-- predictable:capability={"authors":["runner"],"backlog":false,"covers":["src/backends/claude-cli/__cases__","src/cli/__cases__","src/config/__cases__","src/journal/__cases__","src/loader/__cases__","src/runtime/__cases__"],"created":"","guidelines":[],"id":"SPEC-133","lastModified":"","lastVerified":"","proseDigest":"dd75fee781fef76e","relatedSpecs":[]} -->
**Areas:** Testing Fakes

The **/__cases__/*.cases.ts files under src are generated tables of test cases; they are not edited by hand. Each exported table is an object with fixtures (named values the rows refer to, often empty), inputs (the names of the input columns), equivalents (empty in every table) and cases, a list of rows. Each row has a numeric id, one value per input column and the expected output columns. Each file also exports the type of one row of each of its tables (for example BudgetLimitCase). A test file in the folder that holds the __cases__ folder imports the tables and runs one test per row, with the row's id at the start of the test name.

The tables cover: the claude-cli flags and result (optionFlags, fixedFlags, agentResult), the run command's output and run states (runOutput, runStates), the config (backendConcurrency, agentTimeout, permissionMode, configErrors), the journal and resume (runDirFiles, journalEvents, resumeCache), the loader (loadErrors, workflowResolution) and the runtime (budgetLimit, budgetFlag, parallelResults, pipelineItems, inFlightLimits, hardCaps, failurePolicy).
