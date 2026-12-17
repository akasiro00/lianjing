/// <reference types="vite/client" />
declare module 'sortablejs';
/// <reference types="element-plus/global" />

import { IElectronAPI } from './types/ipcTypes';

declare global {
    interface Window {
        electronAPI: IElectronAPI;
        $errorHandler: any;
    }
}

