# Explore briefs

Fill every `<...>` and send as the prompt of an Explore subagent. The subagent sees only its brief, so paste the terms table from [principles.md](principles.md) in full.

## Tune

```
Explore <scope> in this repo and report architectural friction. Do not edit any file.
Use these terms: <Terms table from principles.md>.

Look for:
- concepts that need jumping between many small modules to understand;
- shallow modules, whose interface is nearly as complex as the implementation;
- logic split into pure functions for testing while the bugs live in how they are called;
- modules that leak across their seams, or depend in the wrong direction;
- code that is untested or hard to test through its current interface.
Apply the deletion test to each suspect: if deleting it would make its complexity
vanish, it is a pass-through worth merging.

Return one entry per candidate: files, problem, principle broken, proposed change,
dependency category (in-process, local stand-in, remote owned, external), evidence.
```

## Overhaul

```
Map the current architecture of this repo for a planned change: <goal>. Do not edit any file.
Use these terms: <Terms table from principles.md>.

Report:
- the main modules, what each owns, and how they talk (calls, events, shared data);
- external dependencies and where the code binds to them;
- stored data and shared state, and which modules read or write each;
- the parts that would have to change to reach the goal, with file paths;
- risks: untested areas, hidden coupling, data migrations.
Keep it to facts you can point to in the code.
```
