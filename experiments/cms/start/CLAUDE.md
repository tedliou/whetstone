# Presswork

A content management system. Each change is described in a `SPEC.md` on its own branch and merged into `main` when it is done.

Merge: auto

## This machine

- Build, run, and test in Docker containers only. Install nothing on the machine itself: no packages with npm, pip, or anything else outside a container.
- Other copies of this project run on the same Docker. `COMPOSE_PROJECT_NAME` and `PORT` are already set in the environment and belong to this copy. Touch no container, image, volume, or network of another project, and never prune.
- Docker has about 8 GB of memory. Stop what you started when you are done.
- There is no remote. Work only inside this repository.
