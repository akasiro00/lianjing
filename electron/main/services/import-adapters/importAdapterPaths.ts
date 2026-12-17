import fs from 'node:fs';
import path from 'node:path';

export interface ImportAdapterDirectoryOptions {
    isPackaged: boolean;
    projectRoot: string;
    resourcesPath: string;
    storageRoot: string;
    userDataPath: string;
    portableExecutableDir?: string;
}

export interface ImportAdapterDirectories {
    userDirectory: string;
    referenceDirectory: string;
    legacyDirectory?: string;
}

export function resolveImportAdapterDirectories(
    options: ImportAdapterDirectoryOptions,
): ImportAdapterDirectories {
    const userStorageRoot = options.portableExecutableDir
        ? path.join(options.portableExecutableDir, 'data')
        : options.userDataPath;
    const userDirectory = path.resolve(userStorageRoot, 'import-adapters');
    const legacyDirectory = path.resolve(options.storageRoot, 'import-adapters');

    return {
        userDirectory,
        referenceDirectory: options.isPackaged
            ? path.resolve(options.resourcesPath, 'import-adapters')
            : path.resolve(options.projectRoot, 'docs', 'import-adapters'),
        ...(legacyDirectory !== userDirectory ? { legacyDirectory } : {}),
    };
}

export function migrateLegacyImportAdapters(directories: ImportAdapterDirectories): boolean {
    const legacyDirectory = directories.legacyDirectory;
    if (!legacyDirectory || !fs.existsSync(legacyDirectory)) return false;
    if (fs.existsSync(directories.userDirectory)
        && fs.readdirSync(directories.userDirectory).length > 0) return false;

    const legacyIndexPath = path.join(legacyDirectory, 'index.json');
    if (!fs.existsSync(legacyIndexPath)) return false;

    let fileNames: string[];
    try {
        const index = JSON.parse(fs.readFileSync(legacyIndexPath, 'utf8')) as {
            adapters?: Array<{ fileName?: unknown }>;
        };
        if (!Array.isArray(index.adapters)) return false;
        fileNames = index.adapters.map(entry => {
            if (typeof entry.fileName !== 'string'
                || path.basename(entry.fileName) !== entry.fileName
                || path.extname(entry.fileName).toLowerCase() !== '.json') {
                throw new Error('Invalid legacy adapter file name');
            }
            const sourcePath = path.join(legacyDirectory, entry.fileName);
            if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
                throw new Error('Missing legacy adapter package');
            }
            return entry.fileName;
        });
    } catch {
        return false;
    }

    const stagingDirectory = `${directories.userDirectory}.migration-${process.pid}`;
    try {
        fs.rmSync(stagingDirectory, { recursive: true, force: true });
        fs.mkdirSync(stagingDirectory, { recursive: true });
        fileNames.forEach(fileName => {
            fs.copyFileSync(
                path.join(legacyDirectory, fileName),
                path.join(stagingDirectory, fileName),
            );
        });
        fs.copyFileSync(legacyIndexPath, path.join(stagingDirectory, 'index.json'));
        if (fs.existsSync(directories.userDirectory)) fs.rmdirSync(directories.userDirectory);
        fs.renameSync(stagingDirectory, directories.userDirectory);
        return true;
    } catch {
        fs.rmSync(stagingDirectory, { recursive: true, force: true });
        return false;
    }
}
