import { ENV, queryJson, randomString, store } from '@opencloud-eu/k6-tdk/lib/utils'
import { randomBytes } from 'k6/crypto'
import exec from 'k6/execution'
import { Options } from 'k6/options'
import { times } from 'lodash'

import { clientFor } from '@/shortcuts'
import { envValues } from '@/values'

interface Environment {
  actorData: {
    actorLogin: string;
    actorPassword: string;
    actorRoot: string;
  }[];
}

/**/
const settings = {
  ...envValues(),
  assets: {
    size: parseInt(ENV('ASSET_SIZE', '1000'), 10),
    quantity: parseInt(ENV('ASSET_QUANTITY', '10'), 10)
  }
}

/**/
export const options: Options = {
  vus: 1,
  insecureSkipTLSVerify: true
}

export async function setup(): Promise<Environment> {
  const adminClient = clientFor({ userLogin: settings.admin.login, userPassword: settings.admin.password })

  const actorData = await Promise.all(times(options.vus || 1, async () => {
    const [actorLogin, actorPassword] = [randomString(), randomString()]
    const createUserResponse = await adminClient.user.createUser({ userLogin: actorLogin, userPassword: actorPassword })
    const [actorId] = queryJson('$.id', createUserResponse.body)
    await adminClient.user.enableUser({ userId: actorLogin })

    const actorClient = clientFor({ userLogin: actorLogin, userPassword: actorPassword })
    const getMyDrivesResponse = await actorClient.me.getMyDrives({ params: { $filter: "driveType eq 'personal'" } })
    const [actorRoot = actorLogin] = queryJson("$.value[?(@.driveType === 'personal')].id", getMyDrivesResponse?.body)

    return {
      actorLogin,
      actorPassword,
      actorId,
      actorRoot
    }
  }))

  return {
    actorData
  }

}

export default async function actor({ actorData }: Environment): Promise<void> {
  const { actorLogin, actorPassword, actorRoot } = actorData[exec.vu.idInTest - 1]
  const actorStore = store(actorLogin)

  const actorClient = await actorStore.setOrGet('client', async () => {
    return clientFor({ userLogin: actorLogin, userPassword: actorPassword })
  })
  const data = randomBytes(settings.assets.size * 1000)

  await Promise.all(times(settings.assets.quantity, async (i) => {
    await actorClient.resource.uploadResource({
      root: actorRoot,
      resourcePath: [exec.scenario.iterationInTest, actorLogin, i].join('-'),
      resourceBytes: data
    })
  }))
}

export async function teardown({ actorData }: Environment): Promise<void> {
  const adminClient = clientFor({ userLogin: settings.admin.login, userPassword: settings.admin.password })

  await Promise.all(actorData.map(async ({ actorLogin }) => {
    await adminClient.user.deleteUser({ userId: actorLogin })
  }))
}
