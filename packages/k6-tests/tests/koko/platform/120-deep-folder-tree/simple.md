# Description

The `120 deep folder tree` test builds deep folder chains in one shared space and uploads small files at the bottom of each chain,
so that every write has many ancestors, and all of them share the same root folder.
The amount of work is fixed (VUs x iterations), so runs on different systems can be compared by their duration.
At the end, the size the platform reports for the test folder is checked against the size of all uploads.


## Procedure

* `admin` creates a folder `deep-folder-tree-$RANDOM` in the seeded container (`SEED_CONTAINER_NAME`).
* each `user` logs into the system individually and creates a folder of its own inside that folder.
* each `user iteration` creates a folder `iteration-$ITERATION`, a chain of `TEST_KOKO_PLATFORM_120_DEPTH` nested folders
  (`d1/d2/...`) inside it, and uploads `TEST_KOKO_PLATFORM_120_FILES` files of `TEST_KOKO_PLATFORM_120_FILE_SIZE` bytes into the deepest one.
* `admin` checks that the size of `deep-folder-tree-$RANDOM` equals VUs x iterations x files x file size
  (check `test folder size matches the planned uploads`), waiting about 10 seconds at most for the size to settle.
* `admin` deletes `deep-folder-tree-$RANDOM`.

The uploaded bytes are counted in the metric `deep_folder_tree_120_uploaded_bytes`.
A failed size check fails the run (threshold `checks{folder_size:true}`, see [failed runs](/k6-tests/docs/run#failed-runs)).

The test needs the seed data (`_seeds-up-k6.js`) with at least `TEST_KOKO_PLATFORM_120_VUS` users,
the users write to the seeded container through the share of the seeded groups.

The number of VUs and iterations is set with the options below, not with `--vus` and `--iterations`:
those would replace the scenario of the test, and the size check would no longer match.
Set `SLEEP_AFTER_REQUEST=0` to send the requests without pauses.


## Available options

* [Shared options](/k6-tests/src/values/env)
* `TEST_KOKO_PLATFORM_120_VUS`: number of VUs
  * default value: `10`
  * `export TEST_KOKO_PLATFORM_120_VUS=20`
* `TEST_KOKO_PLATFORM_120_ITERATIONS`: number of iterations per VU
  * default value: `30`
  * `export TEST_KOKO_PLATFORM_120_ITERATIONS=50`
* `TEST_KOKO_PLATFORM_120_MAX_DURATION`: maximum duration of the test, iterations that did not finish by then are cut off
  * default value: `2h`
  * `export TEST_KOKO_PLATFORM_120_MAX_DURATION=4h`
* `TEST_KOKO_PLATFORM_120_DEPTH`: number of nested folders per iteration
  * default value: `8`
  * `export TEST_KOKO_PLATFORM_120_DEPTH=16`
* `TEST_KOKO_PLATFORM_120_FILES`: number of files uploaded per iteration
  * default value: `5`
  * `export TEST_KOKO_PLATFORM_120_FILES=10`
* `TEST_KOKO_PLATFORM_120_FILE_SIZE`: size of each file in bytes
  * default value: `4096`
  * `export TEST_KOKO_PLATFORM_120_FILE_SIZE=1024`


## How to run the test

please read [here](/k6-tests/docs/run) how the test can be executed, only the script is different
