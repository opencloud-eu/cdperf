# Run the tests

All tests are executed in the same way, only the [options](/k6-tests/src/values/env) and the way of execution differ. Below you can see how this works.

You can find more information on how use or install K6 [here](https://k6.io/docs/get-started/running-k6/). 

All tests need to run with the admin user who is capable of provisioning users. If you have a non standard password for admin, set the environment variables `ADMIN_LOGIN` and `ADMIN_PASSWORD` to match that.

## The following platforms are supported
* [OpenCloud](https://github.com/opencloud-eu/opencloud)
* [ownCloud Core](https://github.com/owncloud/core)
* [Nextcloud](https://github.com/nextcloud/server/)

## Requirements
*  [K6](https://k6.io/) (if k6 should run on the host machine)

## For OpenCloud

### Local K6

```shell
PLATFORM_BASE_URL=https://cloud-domain.org:80 \
k6 run TEST_FILE.js --vus 2 --iterations 5
```

### In docker

```shell
docker run \
-e PLATFORM_BASE_URL=https://cloud-domain.org:80 \
--rm -i grafana/k6 run --vus 2 - < TEST_FILE.js
```

## For ownCloud Server

### Local K6

```shell
PLATFORM_TYPE=ownCloudServer \
PLATFORM_BASE_URL=https://cloud-domain.org:80 \
AUTH_N_PROVIDER_TYPE=basicAuth \
k6 run TEST_FILE.js --vus 2 --iterations 5
```

### In docker

```shell
docker run \
-e PLATFORM_TYPE=ownCloudServer \
-e PLATFORM_BASE_URL=https://cloud-domain.org:80 \
-e AUTH_N_PROVIDER_TYPE=basicAuth \
--rm -i grafana/k6 run --vus 2 - < TEST_FILE.js
```

## For Nextcloud

### Local K6

```shell
PLATFORM_TYPE=nextcloud \
PLATFORM_BASE_URL=https://cloud-domain.org:80 \
AUTH_N_PROVIDER_TYPE=basicAuth \
k6 run TEST_FILE.js --vus 2 --iterations 5
```

### In docker

```shell
docker run \
-e PLATFORM_TYPE=nextcloud \
-e PLATFORM_BASE_URL=https://cloud-domain.org:80 \
-e AUTH_N_PROVIDER_TYPE=basicAuth \
--rm -i grafana/k6 run --vus 2 - < TEST_FILE.js
```

## Failed runs

The `koko/platform` tests, including the mixed test, fail the run when something goes wrong:

* `iteration_errors` counts the iterations that stopped with an error, e.g. a response that could not be parsed.
  k6 only logs such errors (`Uncaught (in promise) ...`), the threshold `count==0` turns them into a failed run.
* `checks` must succeed in at least 99% of all cases (`rate>=0.99`).

A run that crosses a threshold is marked with `✗` in the summary, and k6 exits with code `99`;
`scripts/run-scenario.sh` passes that code on. The thresholds are defined in `src/test/errors.ts`.

## Scenarios

A scenario in `scenarios/<scenario>` bundles the settings of a complete test run of the mixed ramping test
(`koko-platform-000-mixed-ramping-k6.js`): the connection settings in `.env` (copy `.env.template` and adjust it),
the shared settings in `setup/setup`, and one `setup/setup_*` file per load level.
Build the artifacts first (`pnpm build`), then use `scripts/run-scenario.sh`:

```shell
# provision the users, groups and data of the scenario
scripts/run-scenario.sh bootstrap-up release

# run one load level, here scenarios/release/setup/setup_60m_75_vu
scripts/run-scenario.sh run release setup_60m_75_vu

# remove what bootstrap-up created
scripts/run-scenario.sh bootstrap-down release
```

With mise, `mise run scenario <arguments>` does the same, e.g. `mise run scenario run release setup_60m_75_vu`.

`run` runs exactly the setup that is given, and exits with a usage message that lists the available setups
if it is missing or unknown. The summary and the log of the run go to `scenarios/<scenario>/result/<setup>.json`
and `scenarios/<scenario>/result/<setup>.log`.
