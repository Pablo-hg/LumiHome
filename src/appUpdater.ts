import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import releaseNotes041 from '../.github/release-notes/v0.4.1.md?raw'
import releaseNotes042 from '../.github/release-notes/v0.4.2.md?raw'
import releaseNotes043 from '../.github/release-notes/v0.4.3.md?raw'
import releaseNotes044 from '../.github/release-notes/v0.4.4.md?raw'

export interface InstalledAppVersion {
  currentVersionName: string
  currentVersionCode: number
}

export interface AppUpdateReleaseNotes {
  versionName: string
  releaseName: string
  releaseNotes: string
}

export interface AppUpdateInfo {
  currentVersionName: string
  currentVersionCode: number
  releaseAvailable: boolean
  updateAvailable: boolean
  latestVersionName: string | null
  releaseName: string | null
  releaseNotes: string | null
  releaseHistory?: AppUpdateReleaseNotes[] | null
  publishedAt: string | null
  downloadUrl: string | null
  sha256: string | null
  assetName: string | null
  assetSize: number | null
}

export interface AppUpdateDownloadResult {
  readyToInstall: boolean
  assetName: string
  bytesDownloaded: number
}

export interface AppUpdateProgress {
  phase: 'downloading' | 'verifying' | 'ready'
  bytesDownloaded: number
  totalBytes: number | null
  percent: number | null
}

export interface AppUpdateInstallResult {
  permissionRequired: boolean
  installerOpened: boolean
}

interface AppUpdaterPlugin {
  getInstalledVersion(): Promise<InstalledAppVersion>
  checkForUpdate(): Promise<AppUpdateInfo>
  downloadUpdate(options: { downloadUrl: string; sha256: string; assetName: string }): Promise<AppUpdateDownloadResult>
  installDownloadedUpdate(): Promise<AppUpdateInstallResult>
  addListener(eventName: 'downloadProgress', listener: (progress: AppUpdateProgress) => void): Promise<PluginListenerHandle>
}

const AppUpdater = registerPlugin<AppUpdaterPlugin>('AppUpdater')

const WEB_SIMULATION_VERSION_KEY = 'pablo-tablet.simulated-installed-version'
const SIMULATED_PREVIOUS_VERSION = '0.4.2'
const SIMULATED_LATEST_VERSION = '0.4.4'
const SIMULATED_VERSION_CODE = 1044
const SIMULATED_ASSET_SIZE = 3_463_652

function simulatedStartingVersion() {
  if (typeof window === 'undefined' || !import.meta.env.DEV || Capacitor.getPlatform() !== 'web') return null
  return new URLSearchParams(window.location.search).get('simulate-update')
}

function simulatedInstalledVersion() {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(WEB_SIMULATION_VERSION_KEY) ?? simulatedStartingVersion()
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds))
}

const webStatus: AppUpdateInfo = {
  currentVersionName: 'web',
  currentVersionCode: 0,
  releaseAvailable: false,
  updateAvailable: false,
  latestVersionName: null,
  releaseName: null,
  releaseNotes: null,
  releaseHistory: null,
  publishedAt: null,
  downloadUrl: null,
  sha256: null,
  assetName: null,
  assetSize: null,
}

export function appUpdatesSupported() {
  return Capacitor.getPlatform() === 'android' || webUpdateSimulationEnabled()
}

export function webUpdateSimulationEnabled() {
  return simulatedStartingVersion() !== null
}

export function confirmSimulatedWebInstallation(version: string) {
  if (!webUpdateSimulationEnabled()) return
  window.localStorage.setItem(WEB_SIMULATION_VERSION_KEY, version)
}

export function resetSimulatedWebInstallation() {
  if (typeof window !== 'undefined') window.localStorage.removeItem(WEB_SIMULATION_VERSION_KEY)
}

function compareVersions(left: string, right: string) {
  const leftParts = left.split(/[-+]/, 1)[0].split('.').map((part) => Number.parseInt(part.replace(/\D.*$/, ''), 10) || 0)
  const rightParts = right.split(/[-+]/, 1)[0].split('.').map((part) => Number.parseInt(part.replace(/\D.*$/, ''), 10) || 0)
  const length = Math.max(leftParts.length, rightParts.length)
  for (let index = 0; index < length; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

export function releaseNotesForUpdate(update: AppUpdateInfo) {
  const latestVersion = update.latestVersionName
  const releases = (update.releaseHistory ?? [])
    .filter((release) =>
      latestVersion !== null &&
      compareVersions(release.versionName, update.currentVersionName) > 0 &&
      compareVersions(release.versionName, latestVersion) <= 0,
    )
    .sort((left, right) => compareVersions(left.versionName, right.versionName))

  if (releases.length === 0) return update.releaseNotes
  return releases
    .map((release) => {
      const notes = cleanReleaseNotes(release.releaseNotes)
      return `Versión ${release.versionName}\n${notes}`
    })
    .join('\n\n')
}

function cleanReleaseNotes(notes: string) {
  return notes.replace(/^##\s+Novedades\s*/i, '').trim()
}

export function releaseNotesForInstalledVersion(update: AppUpdateInfo, installedVersion: string) {
  const installedRelease = update.releaseHistory?.find(
    (release) => compareVersions(release.versionName, installedVersion) === 0,
  )
  if (installedRelease) return cleanReleaseNotes(installedRelease.releaseNotes)

  if (update.latestVersionName && compareVersions(update.latestVersionName, installedVersion) === 0) {
    return update.releaseNotes ? cleanReleaseNotes(update.releaseNotes) : null
  }

  return null
}

export async function checkForAppUpdate(): Promise<AppUpdateInfo> {
  if (webUpdateSimulationEnabled()) {
    const currentVersionName = simulatedInstalledVersion() ?? SIMULATED_PREVIOUS_VERSION
    const updateAvailable = currentVersionName !== SIMULATED_LATEST_VERSION
    return {
      currentVersionName,
      currentVersionCode: updateAvailable ? 1037 : SIMULATED_VERSION_CODE,
      releaseAvailable: true,
      updateAvailable,
      latestVersionName: SIMULATED_LATEST_VERSION,
      releaseName: 'LumiHome 0.4.4',
      releaseNotes: releaseNotes044.trim(),
      releaseHistory: [
        {
          versionName: '0.4.1',
          releaseName: 'LumiHome 0.4.1',
          releaseNotes: releaseNotes041.trim(),
        },
        {
          versionName: '0.4.2',
          releaseName: 'LumiHome 0.4.2',
          releaseNotes: releaseNotes042.trim(),
        },
        {
          versionName: '0.4.3',
          releaseName: 'LumiHome 0.4.3',
          releaseNotes: releaseNotes043.trim(),
        },
        {
          versionName: '0.4.4',
          releaseName: 'LumiHome 0.4.4',
          releaseNotes: releaseNotes044.trim(),
        },
      ],
      publishedAt: '2026-10-22T00:00:00Z',
      downloadUrl: 'https://github.com/Pablo-hg/LumiHome/releases/download/v0.4.4/Pablo-Tablet-0.4.4.apk',
      sha256: 'simulation-only',
      assetName: 'Pablo-Tablet-0.4.4.apk',
      assetSize: SIMULATED_ASSET_SIZE,
    }
  }
  if (!appUpdatesSupported()) return webStatus
  return AppUpdater.checkForUpdate()
}

export async function getInstalledAppVersion(): Promise<InstalledAppVersion> {
  if (webUpdateSimulationEnabled()) {
    const currentVersionName = simulatedInstalledVersion() ?? SIMULATED_PREVIOUS_VERSION
    return { currentVersionName, currentVersionCode: currentVersionName === SIMULATED_LATEST_VERSION ? SIMULATED_VERSION_CODE : 1037 }
  }
  if (!appUpdatesSupported()) return { currentVersionName: 'web', currentVersionCode: 0 }
  return AppUpdater.getInstalledVersion()
}

export async function downloadAppUpdate(
  update: AppUpdateInfo,
  onProgress?: (progress: AppUpdateProgress) => void,
): Promise<AppUpdateDownloadResult> {
  if (webUpdateSimulationEnabled()) {
    const totalBytes = update.assetSize ?? SIMULATED_ASSET_SIZE
    for (const percent of [12, 28, 47, 69, 86, 100]) {
      await wait(220)
      onProgress?.({ phase: 'downloading', bytesDownloaded: Math.round(totalBytes * percent / 100), totalBytes, percent })
    }
    onProgress?.({ phase: 'verifying', bytesDownloaded: totalBytes, totalBytes, percent: 100 })
    await wait(700)
    onProgress?.({ phase: 'ready', bytesDownloaded: totalBytes, totalBytes, percent: 100 })
    return { readyToInstall: true, assetName: update.assetName ?? 'Pablo-Tablet-0.4.4.apk', bytesDownloaded: totalBytes }
  }
  if (!appUpdatesSupported()) throw new Error('Las actualizaciones solo se pueden instalar desde la tablet Android.')
  if (!update.downloadUrl || !update.sha256 || !update.assetName) throw new Error('La Release no contiene un APK verificable.')
  const listener = onProgress ? await AppUpdater.addListener('downloadProgress', onProgress) : null
  try {
    return await AppUpdater.downloadUpdate({ downloadUrl: update.downloadUrl, sha256: update.sha256, assetName: update.assetName })
  } finally {
    await listener?.remove()
  }
}

export async function installDownloadedAppUpdate(): Promise<AppUpdateInstallResult> {
  if (webUpdateSimulationEnabled()) return { permissionRequired: false, installerOpened: true }
  if (!appUpdatesSupported()) throw new Error('Las actualizaciones solo se pueden instalar desde la tablet Android.')
  return AppUpdater.installDownloadedUpdate()
}
