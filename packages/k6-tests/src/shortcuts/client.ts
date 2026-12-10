import { Client } from '@opencloud-eu/k6-tdk/lib/client'
import { HttpClient, httpClientFactory } from '@opencloud-eu/k6-tdk/lib/utils'
import { CookieJar } from 'k6/http'

import { envValues } from '@/values'

import { authNProviderFor } from './auth'

export const httpClientFor = (p: { userLogin: string, userPassword: string }): HttpClient => {
  const values = envValues()
  const jar = new CookieJar()
  const authNProvider = authNProviderFor({
    jar,
    userLogin: p.userLogin,
    userPassword: p.userPassword
  })

  return httpClientFactory({ authNProvider, baseUrl: values.platform.base_url, params: { jar, timeout: '360s' } })
}

export const clientFor = (p: { userLogin: string, userPassword: string }): Client => {
  return new Client({ httpClient: httpClientFor(p), platform: envValues().platform.type })
}
