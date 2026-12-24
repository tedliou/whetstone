# Stacks

Read this only when a spec's base is another spec's branch, or when a spec depends on one that is not merged yet and the user does not want to wait. The default is to wait for the merge.

A stack uses GitHub's [stacked pull requests](https://docs.github.com/en/pull-requests/get-started/about-stacked-prs): GitHub merges it from the bottom up and moves the next PR onto the base after each merge.

- Shape: a straight chain, one spec per layer, any number of layers. When a spec depends on two unmerged ones, or two specs on the same one, wait for the merge.
- Open: `pr stack` says whether the repo supports it. Open the PRs bottom first, each with the branch below as its base, then link them with `pr stack <bottom> <next> [<more>...]`. When linking fails, say so and wait for the merge.
- Build: bottom first, in one session. Push each layer when its tickets are done and go on to the next; after the top layer, finish each layer from its CI result, bottom first.
- Keep up: `pr restack <number>` merges each layer's lower branch into it, from that PR up, and pushes. Run it before a layer's first ticket and after every push to a lower layer. It refuses a branch with commits that were never pushed.
- Conflict: `restack ... conflict <files>` changed nothing. Merge the lower branch yourself, resolve, run the checks, commit, push, and run it again.
- CI: `ci none` on an upper layer means CI did not run for it, which is not a pass; the PR stays a draft.
