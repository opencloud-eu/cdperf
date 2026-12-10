import { Client } from '@opencloud-eu/k6-tdk/lib/client'
import { endpoints } from '@opencloud-eu/k6-tdk/lib/endpoints'
import { check, ENV, platformGuard, queryXml, randomString, store } from '@opencloud-eu/k6-tdk/lib/utils'
import { sleep } from 'k6'
import { randomBytes } from 'k6/crypto'
import exec from 'k6/execution'
import { Counter } from 'k6/metrics'
import { Options } from 'k6/options'

import { userPool } from '@/pools'
import { clientFor, httpClientFor } from '@/shortcuts'
import { countIterationErrors, getTestRoot, thresholds } from '@/test'
import { getPoolItem } from '@/utils'
import { envValues } from '@/values'

export interface Environment {
  folder: string
}

const settings = {
  ...envValues(),
  vus: parseInt(ENV('TEST_KOKO_PLATFORM_120_VUS', '10'), 10),
  iterations: parseInt(ENV('TEST_KOKO_PLATFORM_120_ITERATIONS', '30'), 10),
  max_duration: ENV('TEST_KOKO_PLATFORM_120_MAX_DURATION', '2h'),
  depth: parseInt(ENV('TEST_KOKO_PLATFORM_120_DEPTH', '8'), 10),
  files: parseInt(ENV('TEST_KOKO_PLATFORM_120_FILES', '5'), 10),
  file_size: parseInt(ENV('TEST_KOKO_PLATFORM_120_FILE_SIZE', '4096'), 10)
}

export const options: Options = {
  insecureSkipTLSVerify: true,
  thresholds: {
    ...thresholds,
    // one failed size check is far below the shared checks rate
    'checks{folder_size:true}': ['rate==1']
  },
  scenarios: {
    deep_folder_tree_120: {
      executor: 'per-vu-iterations',
      exec: 'deep_folder_tree_120',
      vus: settings.vus,
      iterations: settings.iterations,
      maxDuration: settings.max_duration
    }
  }
}

const uploadedBytes = new Counter('deep_folder_tree_120_uploaded_bytes')
const fileBytes = randomBytes(settings.file_size)

const testRootFor = async (p: { client: Client, userLogin: string, isOwner: boolean }): Promise<string> => {
  const testRoot = await getTestRoot({
    client: p.client,
    userLogin: p.userLogin,
    platform: settings.platform.type,
    resourceName: settings.seed.container.name,
    resourceType: settings.seed.container.type,
    isOwner: p.isOwner
  })

  return [testRoot.root, testRoot.path].filter(Boolean).join('/')
}

export async function setup(): Promise<Environment> {
  const adminClient = clientFor({ userLogin: settings.admin.login, userPassword: settings.admin.password })
  const root = await testRootFor({ client: adminClient, userLogin: settings.admin.login, isOwner: true })

  const folder = ['deep-folder-tree', randomString()].join('-')
  await adminClient.resource.createResource({ root, resourcePath: folder })

  return { folder }
}

export const deep_folder_tree_120 = countIterationErrors(async ({ folder }: Environment): Promise<void> => {
  const user = getPoolItem({ pool: userPool, n: exec.vu.idInTest })
  const userStore = store(user.userLogin)

  const client = await userStore.setOrGet('client', async () => {
    return clientFor(user)
  })

  const root = await userStore.setOrGet('root', async () => {
    const userRoot = await testRootFor({ client, userLogin: user.userLogin, isOwner: false })
    sleep(settings.sleep.after_request)

    return userRoot
  })

  const userFolder = await userStore.setOrGet('folder', async () => {
    const resourcePath = [folder, user.userLogin.replace(/[^A-Za-z0-9]/g, '')].join('/')
    await client.resource.createResource({ root, resourcePath })
    sleep(settings.sleep.after_request)

    return resourcePath
  })

  let resourcePath = [userFolder, ['iteration', exec.vu.iterationInInstance + 1].join('-')].join('/')
  await client.resource.createResource({ root, resourcePath })
  sleep(settings.sleep.after_request)

  for (let level = 1; level <= settings.depth; level += 1) {
    resourcePath = [resourcePath, `d${level}`].join('/')
    // eslint-disable-next-line no-await-in-loop -- each level needs its parent
    await client.resource.createResource({ root, resourcePath })
    sleep(settings.sleep.after_request)
  }

  for (let n = 1; n <= settings.files; n += 1) {
    // eslint-disable-next-line no-await-in-loop -- one upload at a time, like a single client
    const uploadResourceResponse = await client.resource.uploadResource({
      root,
      resourcePath: [resourcePath, `file-${n}.txt`].join('/'),
      resourceBytes: fileBytes
    })
    if ([201, 204].includes(uploadResourceResponse.status)) {
      uploadedBytes.add(settings.file_size)
    }
    sleep(settings.sleep.after_request)
  }

  sleep(settings.sleep.after_iteration)
})

export async function teardown({ folder }: Environment): Promise<void> {
  const admin = { userLogin: settings.admin.login, userPassword: settings.admin.password }
  const adminClient = clientFor(admin)
  const adminHttpClient = httpClientFor(admin)
  const root = await testRootFor({ client: adminClient, userLogin: admin.userLogin, isOwner: true })

  const expectedSize = settings.vus * settings.iterations * settings.files * settings.file_size
  const propfindXml = '<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:oc="http://owncloud.org/ns"><d:prop><oc:size/></d:prop></d:propfind>'
  const getFolderSize = (): number => {
    const response = platformGuard(settings.platform.type).isOpenCloud
      ? endpoints.dav.spaces.PROPFIND__get_properties_for_resource(adminHttpClient, { driveId: root, resourcePath: folder, propfindXml })
      : endpoints.dav.files.PROPFIND__get_properties_for_resource(adminHttpClient, { root, resourcePath: folder, propfindXml })
    const [size] = queryXml("$..['oc:size']", response.body)

    return parseInt(size, 10)
  }

  // the size of a folder may be propagated asynchronously, give it a few seconds to settle
  const waitForSize = (attempt: number): number => {
    const size = getFolderSize()
    if (size === expectedSize || attempt >= 10) {
      return size
    }

    sleep(1)
    return waitForSize(attempt + 1)
  }

  check({ val: waitForSize(1), tags: { folder_size: 'true' } }, {
    'test folder size matches the planned uploads': (size) => {
      return size === expectedSize
    }
  })

  await adminClient.resource.deleteResource({ root, resourcePath: folder })
}

export default deep_folder_tree_120
