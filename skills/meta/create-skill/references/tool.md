# Tool mode: create a project tool

A tool is code that runs, so this chapter is never evolution-only: every tool is
human approved. It is a chapter of `guild:create-skill`, not an eighteenth indexed
skill (KTD59 keeps the list at 17). Project tools are a layout 3 capability; on an
older root `guild tool` refuses and says so.

## Steps

1. **Interview.** Capture: tool name (`[a-z][a-z0-9-]*`), kind (`command`, run once
   per call, or `mcp`, a long-lived MCP server), what it does, the interpreter, the
   arguments it takes, every path it must read, every path it must write, and
   whether it needs the network. Do not guess a path; ask.
2. **Draft.** Write `.guild/tools/proposed-<name>/tool.yaml` and the script beside it:

   ```yaml
   name: <name>
   kind: command            # or mcp
   description: <one line>
   scope: project           # workspace, at a workspace root, shares it with children
   interpreter: node        # program name or absolute path
   command: run.js          # a file inside this folder
   args: []                 # fixed arguments
   args_schema:             # command tools: what a call may pass (JSON on stdin)
     type: object
     properties:
       query: { type: string, description: what to look up }
     required: [query]
   env: []                  # mcp tools: environment variable NAMES passed through
   dependencies: []         # other files in this folder the script loads
   read_paths: []           # relative to the project root, or absolute
   write_paths: []
   network: none            # or allow
   timeout: 30              # seconds
   ```

   Unknown keys, a script outside the folder, or a value where `env` wants a name
   are refused.
3. **Dry run.** `guild tool dry-run <name> --args '<json>'` runs the draft inside the
   tool sandbox only (never unconfined) and shows its output. Fix and repeat.
4. **Human approval.** Tell the user to run, in their own terminal:
   `guild tool approve <name> --approver "<their name>"`. It shows the exact command,
   interpreter version, script and dependency hashes, declared paths and network
   policy, and, where this platform has no sandbox, a separate line saying the tool
   runs unconfined. The user types the tool name to approve. Never run this command
   yourself and never write `approval.json`; the PreToolUse guard denies both.
5. **Register.** Approval pins one digest over the whole execution manifest and moves
   `proposed-<name>/` to `.guild/tools/<name>/`.

## After registration

- Call it with `guild tool run <name> --args '<json>'`, or through the Guild MCP
  server as `tool_<name>` (hyphens become underscores). It is callable in the session
  that approved it.
- Any change to the script, a dependency, the interpreter, an argument, a declared
  path or the network policy voids the approval: the tool is refused until the user
  approves it again.
- An `mcp` tool starts only through `guild tool mcp <name>`, which checks the same
  pin and starts the server inside the sandbox. With `capabilities.projection` on,
  SessionStart writes that broker entry into the host config.
- A dispatched worker may run a tool only when its live assignment's specialist
  lists the tool under `tools:` in its definition.
- Tools are refused on a host whose PreToolUse deny is not verified.
