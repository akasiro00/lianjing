import { registerFileDialogHandlers } from './fileHandlers/fileDialogHandlers';
import { registerFileParserHandlers } from './fileHandlers/fileParserHandlers';
import { registerFileTextHandlers } from './fileHandlers/fileTextHandlers';

export function registerFileHandlers(): void {
    registerFileDialogHandlers();
    registerFileTextHandlers();
    registerFileParserHandlers();
}
