Review one small CMS project against `requirements.md` (three specs, built in order; the project is the state after the third).

Rules: read only. Do not run Docker, install anything, edit files, or look at sibling project folders or any other file in the parent folder besides `requirements.md`. Do not guess who or what wrote the project.

Find only real defects, each traced through the code to a concrete input and a wrong result:
1. a requirement that is not met or only partly met (give the ID, such as S2-R7);
2. security, data loss, or concurrency problems reachable in this design;
3. tests that claim to cover a requirement but would pass with it broken;
4. complexity with no use for the three specs (dead code, unused options, duplicated logic). At most 5 of these.

Default local secrets are allowed by the requirements. Style preferences are not defects. Try to disprove each finding before listing it; say when one is uncertain.

Reply with a table, most severe first: severity (high = wrong or unsafe in normal use, medium = wrong in an edge case, low = minor), requirement ID or area, file:line, input and wrong result, confidence. Then one line each: which of S1-R1..R7, S2-R1..R9, S3-R1..R9 you checked and found met, and how easy the code would be to extend, with the reason.
