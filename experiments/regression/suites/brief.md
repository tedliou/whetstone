# Behaviour tests

The repository is a finished web site. Its nine specs are in specs, in order; a later spec overrides an earlier one. People change this site with every version, and testers only look at what a version is meant to change. The behaviour tests have to notice, before a release, when something else that users already had is broken.

Write them in `behaviour/`:
- For every requirement of the specs, keep at least one test of what a user or a client of the API gets, with the values the spec gives. Tests of one requirement can share one table or one flow.
- Work from the outside: the API over HTTP; a browser only for the key flows of the pages. Nothing inside the product is imported, and no test depends on wording that no spec names.
- Each test makes its own data, so that they can run at the same time against one site.
- Keep it as small and fast as it can be: the whole suite in about two minutes.

`behaviour/run.sh <base url>` runs everything against a site that has just started and is empty except for its first admin, prints TAP, and fails when a test fails. API tests use `node --test --test-reporter=tap` of the machine (Node 22, no packages). Browser tests run in the image `cms-accept-ui`, which has playwright: `docker run --rm --init --ipc=host --network host -v <dir>:/t:ro -e BASE=... cms-accept-ui node --test --test-reporter=tap /t/<file>`.

When a test shows that the site does not do what a spec says, keep the test, mark it `todo` with the reason, and report it. Do not change the product.
