export type StoragePathKey = 'caseData' | 'mainDb' | 'log'

export interface StoragePathSectionConfig {
  key: StoragePathKey
  heading?: string
  label: string
  description: string
  selectTitle: string
  setErrorMessage: string
  successMessage: string
  restartMessage?: string
  restartDuration?: number
  showRestartClose?: boolean
  divider?: boolean
  reloadAfterSet?: boolean
  legacyConnectivityProbe?: boolean
}

export type StoragePathMap = Record<StoragePathKey, string>
