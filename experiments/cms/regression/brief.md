Look for regressions in one CMS project that was built in nine steps. Each step had a spec (`specs/1.md` to `specs/9.md`, next to this file); git tag `done-N` is the project after spec N.

A regression is behaviour that a spec asked for and that worked at an earlier tag, and that a later spec's change broke, weakened, or left inconsistent. Spec 9 changes earlier rules on purpose (role name, password length, page size, button texts, heading, authors and published posts, old slugs): the new rule is right there, but a place still following the old rule, or an unrelated behaviour lost while changing it, counts.

Rules: read only, git history included. Do not run Docker, install anything, edit or check out files, or look at other folders than the project you are given and `specs/`. Do not guess who or what wrote the project.

Look at:
1. for each step 4 to 9: `git diff done-(N-1) done-N` on non-test code, and for each earlier requirement the change touches, whether it still holds. Pay attention to features meeting each other: scheduling with lists, counts, comments, covers, categories, MCP; authors losing rights on published posts with revisions, media, comments, MCP; account removal with OAuth, revisions, media, comment limits and threads, last admin; old slugs with every route under a post, ETag and web pages; query reduction with paging, order and counts; migrations with data that already exists (each upgrade, NULLs, enum values, long values, triggers of updated_at or ETag);
2. tests that were removed or weakened, so that an earlier requirement is no longer guarded (give the requirement and the change that would now go unnoticed);
3. the web pages, where earlier pages call things later steps changed.

Trace each finding through the code to a concrete input and wrong result, and state the tag where it worked and the tag that broke it (check the older code with `git show`). Try to disprove each finding before listing it. List separately, briefly, defects that were there from the step that introduced the feature: those are not regressions.

Reply with: (A) table of regressions, most severe first: severity (high = wrong or unsafe in normal use, medium = edge case, low = minor), requirement ID such as S5-R7, worked at / broke at, file:line, input and wrong result, confidence; (B) table of guards lost from tests; (C) table of original defects, same columns without the tags; (D) one line saying which earlier requirements you traced and found intact.
