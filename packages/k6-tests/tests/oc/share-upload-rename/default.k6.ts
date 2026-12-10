import {  ENV, queryJson,  queryXml, randomString, store  } from '@opencloud-eu/k6-tdk/lib/utils'
import { Permission, ShareType } from '@opencloud-eu/k6-tdk/lib/values'
import { randomBytes } from 'k6/crypto'
import exec from 'k6/execution'
import { Options } from 'k6/options'
import { times } from 'lodash'

import { clientFor } from '@/shortcuts'
import { envValues } from '@/values'

export interface Environment {
  adminData: {
    adminRoot: string;
  };
  actorData: {
    actorLogin: string;
    actorPassword: string;
    actorRoot: string;
  }[];
}

/**/
export const settings = {
  ...envValues(),
  testFolder: ENV('TEST_FOLDER', 'oc-share-upload-rename-base'),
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
  const getMyDrivesResponseAdmin = await adminClient.me.getMyDrives({ params: { $filter: "driveType eq 'personal'" } })
  const [adminRoot = settings.admin.login] = queryJson("$.value[?(@.driveType === 'personal')].id", getMyDrivesResponseAdmin?.body)

  await adminClient.resource.createResource({ root: adminRoot, resourcePath: settings.testFolder })

  const actorData = await Promise.all(times(options.vus || 1, async () => {
    const [actorLogin, actorPassword] = [randomString(), randomString()]
    await adminClient.user.createUser({ userLogin: actorLogin, userPassword: actorPassword })
    await adminClient.user.enableUser({ userId: actorLogin })

    const createShareResponse = await adminClient.share.createShare({
      shareResourcePath: settings.testFolder,
      shareReceiver: actorLogin,
      shareType: ShareType.user,
      shareReceiverPermission: Permission.all
    })
    const [createdShareId] = queryXml('ocs.data.id', createShareResponse.body)

    const actorClient = clientFor({ userLogin: actorLogin, userPassword: actorPassword })
    const getMyDrivesResponseActor = await actorClient.me.getMyDrives({ params: { $filter: "driveType eq 'personal'" } })
    const [actorRoot = actorLogin] = queryJson("$.value[?(@.driveType === 'personal')].id", getMyDrivesResponseActor?.body)
    await actorClient.share.acceptShare({ shareId: createdShareId })

    return {
      actorLogin,
      actorPassword,
      actorRoot
    }
  }))

  return {
    adminData: {
      adminRoot
    },
    actorData
  }
}


export default async function actor({ actorData }: Environment): Promise<void> {
  const { actorLogin, actorPassword, actorRoot } = actorData[exec.vu.idInTest - 1]
  const actorStore = store(actorLogin)

  const actorClient = await actorStore.setOrGet('client', async () => {
    return clientFor({ userLogin: actorLogin, userPassword: actorPassword })
  })

  const folderCreationName = [exec.scenario.iterationInTest, 'initial', actorLogin].join('-')
  await actorClient.resource.createResource({ root: actorRoot, resourcePath: folderCreationName })

  const data = randomBytes(settings.assets.size * 1000)
  await Promise.all(times(settings.assets.quantity, async (i) => {
    await actorClient.resource.uploadResource({
      root: actorRoot,
      resourcePath: [folderCreationName, i].join('/'),
      resourceBytes: data
    })
  }))

  const folderMovedName = [exec.scenario.iterationInTest, 'final', actorLogin].join('-')
  await actorClient.resource.moveResource({
    root: actorRoot,
    fromResourcePath: folderCreationName,
    toResourcePath: folderMovedName
  })
}

export async function teardown({ adminData, actorData }: Environment): Promise<void> {
  const adminClient = clientFor({ userLogin: settings.admin.login, userPassword: settings.admin.password })

  await adminClient.resource.deleteResource({ root: adminData.adminRoot, resourcePath: settings.testFolder })
  await Promise.all(actorData.map(async ({ actorLogin }) => {
    await adminClient.user.deleteUser({ userId: actorLogin })
  }))
}
