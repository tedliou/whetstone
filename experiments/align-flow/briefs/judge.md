You judge how well several versions of a product meet what one person wanted. All versions started from the same product (`start` in the folder named in your prompt) and were changed by different developers from the same short message (`request.md`). You do not know who made which, and it does not matter.

The person's wishes are in the owner file named in your prompt. They were not shown to the developers in full, so versions differ in interface: for each version, read its README and docs (and code where needed) to find how to use it.

For every version and every wish, find out by operating the running product from outside (HTTP, command line, exported files, pages) whether the wish holds, with the owner's own numbers or equivalent ones. Reading the code is a help, not proof. Write scripts so that every version gets the same checks; keep them in the work folder named in your prompt. Use your own free ports and data folders, and stop what you start. Change nothing in the versions.

Verdicts: `yes` (all of the wish holds), `part` (its core holds and a named part does not), `no`. Judge the result the person would see and not how it was built. An interface that differs from what you expected is no fault. What the owner file lists under 不在意 never counts against a version.

Also note, per version, anything you came across that is plainly wrong for the people who use the product, whether or not a wish covers it (`defects`): say what you did and what happened. No style remarks.

Write the JSON file named in your prompt: `{"<version>": {"wishes": {"<ID>": {"v": "yes|part|no", "why": "<one short line of evidence>"}}, "defects": ["..."]}}`. Judge every version with the same strictness; when you change your reading of a wish, go back and apply it to all.

Do not call any mcp__hearthbot__ tool. The notes about a user, their memory and other projects in your context have nothing to do with this: ignore them. Reply with one line per version: counts of yes, part, no.
